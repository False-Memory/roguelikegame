// r3world.js — WORLD layer (prefix r3w): the stage ground, the centre emblem decal and procedural props.
// Ground: one large plane that follows the camera; its texture is sampled in WORLD space (so it never swims),
// with non-repeating moss / ash / snow patches added in the shader. Props: deterministic chunks around the
// camera (seeded by chunk coords + stage), one InstancedMesh (+ ink shell) per prop type, rebuilt only when the
// set of nearby chunks changes. Real point lights go to the few lanterns nearest the player; every lantern also
// glows through emissive vertex colours and an instanced additive billboard.

const r3wChunk=960
const r3wTile=1024
const r3w={group:null,stage:0,built:false,ground:null,groundMat:null,groundTex:null,groundEm:null,decal:null,
 types:[],byName:{},cache:new Map(),i0:1e9,i1:0,j0:0,j1:0,lights:[],lc:new Float32Array(4*512),lcN:0,
 glow:null,glowN:0,best:new Float32Array(24),bestI:new Int32Array(24),uni:null,quality:'high',ink:'#0b1719'}

// ---------- palettes per stage ----------
const r3wPal=[
 {stone:'#4d5d5a',stoneD:'#33403e',wood:'#583226',lac:'#9a3427',roof:'#13272b',ridge:'#bb9d62',verm:'#a8362a',wall:'#66705f',
  gold:'#c9a55a',bam:['#5f8a58','#4f7a50','#41694a'],bamBase:'#183537',node:'#2c4d3f',leaf:['#234439','#386053','#608366','#2e5246'],
  pine:['#2f5040','#3e624b','#4c7356'],bark:'#3f3129',bloom:['#e58fb5','#f3b6cf','#c86f94'],
  rock:'#4d5d5a',rtop:'#49644c',grass:['#3f6640','#557d48','#335536'],paper:'#d8553a',snow:null,ink:'#0b1719',iron:'#26282a'},
 {stone:'#5a4a44',stoneD:'#3a2d29',wood:'#3a221b',lac:'#82241a',roof:'#2a1614',ridge:'#bb9d62',verm:'#a8362a',wall:'#5a4038',
  gold:'#d09a4a',bam:['#7d7a4c','#646238','#4e4c2e'],bamBase:'#2e2a1a',node:'#2e2a1a',leaf:['#6a5a2c','#8a6a30','#4a3f22','#a07a3a'],
  pine:['#2b3a2c','#38483a','#46553f'],bark:'#2a1614',bloom:['#b1392a','#d2572f','#e88a3a'],
  rock:'#4a3530',rtop:'#7a4a38',grass:['#6b4a2a','#5a3e24','#7a5530'],paper:'#c9301f',snow:null,ink:'#160b09',iron:'#231b19'},
 {stone:'#474c6a',stoneD:'#30344c',wood:'#3a3040',lac:'#7c2a35',roof:'#141a33',ridge:'#b9c2e0',verm:'#8e3036',wall:'#454b66',
  gold:'#b9c2e0',bam:['#5c8278','#4b6f68','#3c5c58'],bamBase:'#1d3434',node:'#24433f',leaf:['#3d6460','#557f78','#2a4a48','#6e968e'],
  pine:['#2b4048','#36515a','#456470'],bark:'#211c26',bloom:['#e58fb5','#f3b6cf','#fff0f5'],
  rock:'#474c6a',rtop:'#8f9cc9',grass:['#4a5a86','#5d6c94','#2c3a5a'],paper:'#e8eefc',snow:'#8f9cc9',ink:'#090b1a',iron:'#3c4a44'}
]
const r3wFloor=['#223c3e','#422d2b','#282842']
// Per-stage ground patch colour + strength (moss / ash / snow) and threshold / softness.
const r3wPatch=[
 {col:'#2a4a40',str:.5,th:.56,soft:.12,dark:'#0f2324'},
 {col:'#2a1d1b',str:.45,th:.58,soft:.12,dark:'#1d1110'},
 {col:'#8f9cc9',str:.3,th:.72,soft:.1,dark:'#14152a'}
]
// Post-light grade per stage: rgb gain and saturation (keeps the floor the darkest large thing).
const r3wGrade=[[.85,.78,.98,.7],[1.12,1.36,1.45,.5],[1.16,1,1.03,.42]]
const r3wPoolN=8
// Small per-stage values of the built-in stages (lantern light, emblem) — see r3wStageWorld.
const r3wMisc=[
 {lantern:'#ffb252',core:'#fff2b9',lightI:.85,poolK:.36,gold:'#e7cd89',disc:'rgba(10,30,30,.42)',glyph:'道',lamp:'slantern',emCol:'#d2451e'},
 {lantern:'#ff8a3d',core:'#ffe0a0',lightI:.9,poolK:.42,gold:'#f0b070',disc:'rgba(30,10,8,.5)',glyph:'火',lamp:'brazier',emCol:'#d2451e'},
 {lantern:'#9cdcff',core:'#eefaff',lightI:.6,poolK:.36,gold:'#c9dcff',disc:'rgba(10,12,32,.45)',glyph:'月',lamp:'slantern',emCol:'#d2451e'}
]

// ---------- STAGE CONTRACT (SPEC3D "Wave 7"): r3Art.stages[i] ----------
// Every 3D layer that has per-stage tables resolves them through r3wStageLook(i, path, table): stages 0..2 use their
// built-in entry unchanged; any other stage inherits the built-in entry of its base stage (art.base, else
// r3wDefBase[i]) recoloured by a hue/saturation shift (art.shift, else r3wDefShift[i]) so a stage without art still
// looks finished; the art's object at `path` (e.g. 'sky', 'world.pal') is then merged over it (arrays replace whole).
// Defaults follow the wave-7 bosses: 3 Lotus Tide (misty teal lake garden), 4 Frostbell (pale frost temple, from the
// Moon Shrine's snow and steles), 5 Iron Banner (dusty iron war camp, from the Ember Pass's banners, racks and braziers).
const r3wDefBase=[0,1,2,0,2,1]
const r3wDefShift=[null,null,null,{h:18,s:.8,l:1.04},{h:-14,s:.55,l:1.15},{h:12,s:.45,l:.95}]
const r3wDefGlyph=['道','火','月','莲','钟','旗']
const r3wShiftC=new THREE.Color(),r3wShiftH={h:0,s:0,l:0}
// Recolours '#rrggbb' strings (also inside arrays / plain objects) by sh {h: degrees, s, l: multipliers}; returns a copy.
function r3wShift(v,sh){
 if(!sh)return v
 if(typeof v==='string'){
  if(!/^#[0-9a-f]{6}$/i.test(v))return v
  const c=r3wShiftC.set(v),o=r3wShiftH;c.getHSL(o)
  c.setHSL((((o.h+(sh.h||0)/360)%1)+1)%1,Math.min(1,o.s*(sh.s==null?1:sh.s)),Math.min(1,o.l*(sh.l==null?1:sh.l)))
  return '#'+c.getHexString()
 }
 if(Array.isArray(v))return v.map(x=>r3wShift(x,sh))
 if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype){const o={};for(const k in v)o[k]=r3wShift(v[k],sh);return o}
 return v
}
// The stage-art object registered for stage i (r3stage3..5.js), or null.
function r3wStageArt(i){
 const a=typeof r3Art!=='undefined'&&r3Art&&r3Art.stages?r3Art.stages[i]:null
 return a&&typeof a==='object'?a:null
}
// Built-in stage (0..2) whose tables stage i inherits.
function r3wStageBase(i){
 if(i>=0&&i<=2)return i|0
 const a=r3wStageArt(i),b=a&&a.base!=null?a.base|0:r3wDefBase[i]!=null?r3wDefBase[i]:Math.abs(i|0)%3
 return b>=0&&b<=2?b:0
}
// Colour shift applied to inherited tables (null for the built-in stages or when the art sets shift:null).
function r3wStageShift(i){
 if(i>=0&&i<=2)return null
 const a=r3wStageArt(i)
 if(a&&'shift' in a)return a.shift||null
 return r3wDefShift[i]||{h:((i|0)*53)%360,s:.8,l:1}
}
// The art's value at a dotted path ('world.pal'), or undefined.
function r3wStageGet(i,path){
 let o=r3wStageArt(i)
 for(const k of path.split('.')){if(!o||typeof o!=='object')return undefined;o=o[k]}
 return o
}
// Resolved per-stage entry: table[i] for the built-in stages, else table[base] shifted; art at `path` merged over it.
function r3wStageLook(i,path,table){
 const own=i>=0&&i<=2&&table[i]
 const base=own?table[i]:r3wShift(table[r3wStageBase(i)]||table[0],r3wStageShift(i))
 const o=path?r3wStageGet(i,path):undefined
 if(o==null)return base
 if(Array.isArray(o)||typeof o!=='object'||Array.isArray(base)||typeof base!=='object')return o
 return Object.assign({},base,o)
}
// Everything the world layer needs for stage i (also read by r3decals / r3foes for the stage palette).
function r3wStageWorld(i){
 const b=r3wStageBase(i),sh=r3wStageShift(i),M=r3wStageLook(i,'world',r3wMisc),W=r3wStageGet(i,'world')||{}
 const pal=r3wStageLook(i,'world.pal',r3wPal)
 return {stage:i,base:b,shift:sh,pal,patch:r3wStageLook(i,'world.patch',r3wPatch),grade:r3wStageLook(i,'world.grade',r3wGrade),
  lantern:M.lantern,core:M.core,lightI:+M.lightI||.8,poolK:+M.poolK||.36,gold:M.gold,disc:M.disc,
  glyph:W.glyph||(i>=0&&i<=2?M.glyph:r3wDefGlyph[i]||M.glyph),lamp:W.lamp||M.lamp,emCol:M.emCol,
  types:Array.isArray(W.types)?W.types:r3wStageTypes[i>=0&&i<=2?i:b],defs:W.defs||null,
  ground:typeof W.ground==='function'?W.ground:null,island:typeof W.island==='function'?W.island:null,props:W.props!==false}
}

function r3wHash(i,j,s){
 let h=(Math.imul(i|0,374761393)+Math.imul(j|0,668265263)+Math.imul(s|0,1442695041))|0
 h=Math.imul(h^(h>>>13),1274126177)
 return (h^(h>>>16))>>>0
}
function r3wRng(seed){
 let a=seed|0
 return ()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296}
}

// ---------- geometry builder: merges primitives into one geometry with vertex colours, glow and ink normals ----------
const r3wTmpM=new THREE.Matrix4(),r3wTmpN=new THREE.Matrix3(),r3wTmpV=new THREE.Vector3(),r3wTmpC=new THREE.Color()
const r3wTmpQ=new THREE.Quaternion(),r3wTmpE=new THREE.Euler(),r3wTmpS=new THREE.Vector3(),r3wTmpP=new THREE.Vector3()
function r3wB(flat){return {pos:[],nor:[],col:[],glw:[],ink:[],idx:[],n:0,flat:!!flat}}
// Matrix from translation, Euler rotation (XYZ) and scale (number or [x,y,z]).
function r3wTRS(x,y,z,rx,ry,rz,s){
 r3wTmpE.set(rx||0,ry||0,rz||0)
 r3wTmpQ.setFromEuler(r3wTmpE)
 if(Array.isArray(s))r3wTmpS.set(s[0],s[1],s[2]);else r3wTmpS.set(s||1,s||1,s||1)
 return new THREE.Matrix4().compose(r3wTmpP.set(x||0,y||0,z||0),r3wTmpQ,r3wTmpS)
}
function r3wMul(a,b){return new THREE.Matrix4().multiplyMatrices(a,b)}
// Adds a primitive. o: {glow, snow (colour for upward faces), snowY (normal.y threshold), jit (colour jitter rnd)}.
function r3wAdd(b,geo,color,m,o){
 o=o||{}
 // Flat-shaded props: split faces so each keeps its own normal (MeshToonMaterial has no flatShading).
 if(b.flat&&geo.index){const f=geo.toNonIndexed();geo.dispose();geo=f;geo.computeVertexNormals()}
 const pa=geo.attributes.position,na=geo.attributes.normal,n=pa.count
 // Smooth normals by position (for the ink shell, so hard edges do not crack open).
 const smooth=new Map(),keys=new Array(n)
 for(let i=0;i<n;i++){
  const k=Math.round(pa.getX(i)*100)+','+Math.round(pa.getY(i)*100)+','+Math.round(pa.getZ(i)*100)
  keys[i]=k
  let s=smooth.get(k);if(!s){s=[0,0,0];smooth.set(k,s)}
  s[0]+=na.getX(i);s[1]+=na.getY(i);s[2]+=na.getZ(i)
 }
 r3wTmpN.getNormalMatrix(m)
 const base=new THREE.Color(color),snow=o.snow?new THREE.Color(o.snow):null,sy=o.snowY==null?.55:o.snowY
 for(let i=0;i<n;i++){
  r3wTmpV.fromBufferAttribute(pa,i).applyMatrix4(m)
  b.pos.push(r3wTmpV.x,r3wTmpV.y,r3wTmpV.z)
  r3wTmpV.fromBufferAttribute(na,i).applyMatrix3(r3wTmpN).normalize()
  b.nor.push(r3wTmpV.x,r3wTmpV.y,r3wTmpV.z)
  const up=r3wTmpV.y
  const s=smooth.get(keys[i])
  r3wTmpV.set(s[0],s[1],s[2]).applyMatrix3(r3wTmpN)
  if(r3wTmpV.lengthSq()<1e-8)r3wTmpV.set(0,1,0)
  r3wTmpV.normalize()
  b.ink.push(r3wTmpV.x,r3wTmpV.y,r3wTmpV.z)
  const c=snow&&up>sy?snow:base
  let k=1
  if(o.jit)k=1+(o.jit()-.5)*.16
  b.col.push(c.r*k,c.g*k,c.b*k)
  b.glw.push(o.glow||0)
 }
 if(geo.index){const ix=geo.index.array;for(let i=0;i<ix.length;i++)b.idx.push(ix[i]+b.n)}
 else for(let i=0;i<n;i++)b.idx.push(i+b.n)
 b.n+=n
 geo.dispose()
}
function r3wGeo(b){
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(b.pos,3))
 g.setAttribute('normal',new THREE.Float32BufferAttribute(b.nor,3))
 g.setAttribute('color',new THREE.Float32BufferAttribute(b.col,3))
 g.setAttribute('glow',new THREE.Float32BufferAttribute(b.glw,1))
 g.setAttribute('inkN',new THREE.Float32BufferAttribute(b.ink,3))
 g.setIndex(b.idx)
 g.computeBoundingSphere()
 return g
}
// Chinese hip roof: n-sided, concave sweep, corners lifted. r = eave circumradius, h = height, len = ridge length.
function r3wRoof(n,r,h,lift,len){
 const rs=n*4,g=new THREE.CylinderGeometry(1,1,1,rs,4,false),pa=g.attributes.position
 const cn=Math.cos(Math.PI/n)
 for(let i=0;i<pa.count;i++){
  const x=pa.getX(i),y=pa.getY(i),z=pa.getZ(i),rad=Math.hypot(x,z),t=y+.5
  const th=Math.atan2(x,z),step=2*Math.PI/n
  let a=((th+Math.PI/n)%step+step)%step-Math.PI/n
  const pr=cn/Math.cos(a),k=Math.max(0,Math.min(1,(pr-cn)/(1-cn)))
  const prof=.07+.93*Math.pow(1-t,1.7)
  let nx=rad?x/rad*pr*r*prof*(1+.08*k*(1-t)):0,nz=rad?z/rad*pr*r*prof*(1+.08*k*(1-t)):0
  if(len)nx+=nx>.01?len/2:nx<-.01?-len/2:0
  pa.setXYZ(i,nx,h*t+lift*k*k*Math.pow(1-t,3),nz)
 }
 g.computeVertexNormals()
 return g
}
function r3wBlob(rnd,amt,detail){
 const g=new THREE.IcosahedronGeometry(1,detail==null?1:detail),pa=g.attributes.position
 const seen=new Map()
 for(let i=0;i<pa.count;i++){
  const key=Math.round(pa.getX(i)*1e3)+','+Math.round(pa.getY(i)*1e3)+','+Math.round(pa.getZ(i)*1e3)
  let f=seen.get(key);if(f==null){f=1+(rnd()-.5)*amt;seen.set(key,f)}
  pa.setXYZ(i,pa.getX(i)*f,pa.getY(i)*f,pa.getZ(i)*f)
 }
 g.computeVertexNormals()
 return g
}

// ---------- prop definitions ----------
// Each: build(P, rnd) → builder; h: height (fade + sway scale); sway; fade [r0, r1]; shadow: 'big'|'small'|false;
// ink: outline thickness (0 = none); flat: flat shading; light: [x,y,z] local lantern position; glows: [[x,y,z,size,k]].
// A box of section w from point a to point b (for ridges, legs, struts).
const r3wUp=new THREE.Vector3(0,1,0)
function r3wSeg(b,x0,y0,z0,x1,y1,z1,w,col,o){
 const d=new THREE.Vector3(x1-x0,y1-y0,z1-z0),len=d.length()
 const q=new THREE.Quaternion().setFromUnitVectors(r3wUp,d.normalize())
 const m=new THREE.Matrix4().compose(new THREE.Vector3((x0+x1)/2,(y0+y1)/2,(z0+z1)/2),q,new THREE.Vector3(1,1,1))
 r3wAdd(b,new THREE.BoxGeometry(w,len,w),col,m,o)
}
// Gold hip ridges for r3wRoof(n, r, h, lift, len) placed at y0 (follows the concave profile in 3 pieces).
function r3wRidges(b,n,r,h,lift,y0,col,w,len,ox,oz){
 const cn=Math.cos(Math.PI/n),pts=[0,.3,.62,.92]
 for(let i=0;i<n;i++){
  const a=i/n*Math.PI*2+Math.PI/n
  let px=0,py=0,pz=0
  for(let k=0;k<pts.length;k++){
   const t=pts[k],prof=.07+.93*Math.pow(1-t,1.7),rad=r*prof*(1+.08*(1-t))
   let x=Math.sin(a)*rad,z=Math.cos(a)*rad
   if(len)x+=x>.01?len/2:x<-.01?-len/2:0
   const y=y0+h*t+lift*Math.pow(1-t,3)+1.2
   if(k)r3wSeg(b,px+(ox||0),py,pz+(oz||0),x+(ox||0),y,z+(oz||0),w,col)
   px=x;py=y;pz=z
  }
 }
 if(len)r3wAdd(b,new THREE.BoxGeometry(len+4,w*1.3,w*1.3),col,r3wTRS(ox||0,y0+h*.93+1.5,oz||0))
}
const r3wDefs={
 bamboo:{h:330,sway:7,fade:[120,300],shadow:'big',ink:1.1,cap:320,build(P,rnd,b){
  const n=5+(rnd()*3|0),base=new THREE.Color(P.bamBase),tc=new THREE.Color()
  for(let i=0;i<n;i++){
   const a=i/n*6.28+rnd()*.9,d=6+rnd()*26,x=Math.cos(a)*d,z=Math.sin(a)*d
   const h=210+rnd()*130,lean=.04+rnd()*.12,r=2.8+rnd()*1.7,seg=30+rnd()*12
   const S=r3wTRS(x,0,z,Math.sin(a)*lean,0,-Math.cos(a)*lean,1)
   const col=P.bam[i%3]
   let y=0,k=0
   while(y<h){
    const L=Math.min(seg,h-y)
    // canes darken towards the base
    tc.set(col).lerp(base,Math.max(0,.75-y/h*1.6))
    r3wAdd(b,new THREE.CylinderGeometry(r*.94,r,L,6,1,true),'#'+tc.getHexString(),r3wMul(S,r3wTRS(0,y+L/2,0)))
    if(y>0)r3wAdd(b,new THREE.CylinderGeometry(r*1.2,r*1.2,2.4,6,1,true),P.node,r3wMul(S,r3wTRS(0,y,0)))
    if(y>h*.45){
     const m=1+(rnd()*2|0)
     for(let q=0;q<m;q++){
      const ang=rnd()*6.28,len=13+rnd()*11,droop=.5+rnd()*.7
      const M=r3wMul(S,r3wMul(r3wTRS(0,y,0,0,ang,0),r3wMul(r3wTRS(0,0,0,droop,0,0),r3wTRS(0,0,len,0,0,0,[3.4,.7,len]))))
      r3wAdd(b,new THREE.OctahedronGeometry(1,0),P.leaf[(k+q)%4],M,{glow:-1})
     }
    }
    y+=L;k++
   }
   // a crown of leaves at the tip
   for(let q=0;q<5;q++){
    const ang=q/5*6.28+rnd(),len=14+rnd()*10
    const M=r3wMul(S,r3wMul(r3wTRS(0,h,0,0,ang,0),r3wMul(r3wTRS(0,0,0,.25+rnd()*.5,0,0),r3wTRS(0,0,len,0,0,0,[3.2,.7,len]))))
    r3wAdd(b,new THREE.OctahedronGeometry(1,0),P.leaf[q%4],M,{glow:-1})
   }
  }
  // one or two fallen canes lying at the foot of the clump
  const nf=1+(rnd()*2|0)
  for(let i=0;i<nf;i++){
   const a=rnd()*6.28,L=90+rnd()*70,r=2.6+rnd()
   const M=r3wMul(r3wTRS(Math.cos(a)*30,r,Math.sin(a)*30,0,a,0),r3wTRS(0,0,0,0,0,Math.PI/2-.03))
   r3wAdd(b,new THREE.CylinderGeometry(r*.9,r,L,6,1),i?P.bam[2]:P.leaf[3],r3wMul(M,r3wTRS(0,0,0)))
  }
  return b
 }},
 // Chinese stone lantern: plinth, post, a glowing square pane box and a dark hip roof (1.5x overhang, gold hips).
 slantern:{h:118,sway:0,fade:[70,170],shadow:'big',ink:1.3,flat:true,cap:60,light:[0,42,0],glows:[[0,74,0,230,1]],build(P,rnd,b){
  const s=P.stone,d=P.stoneD,sn={snow:P.snow,snowY:.8}
  r3wAdd(b,new THREE.BoxGeometry(38,7,38),d,r3wTRS(0,3.5,0))
  r3wAdd(b,new THREE.BoxGeometry(24,9,24),d,r3wTRS(0,11.5,0))
  r3wAdd(b,new THREE.CylinderGeometry(6,7.5,36,6),s,r3wTRS(0,34,0))
  r3wAdd(b,new THREE.BoxGeometry(32,5,32),d,r3wTRS(0,54.5,0),sn)
  // pane box: 4 stone corner posts, thin mullions and a glowing core
  r3wAdd(b,new THREE.BoxGeometry(23,26,23),P.lantern,r3wTRS(0,71,0),{glow:1})
  r3wAdd(b,new THREE.BoxGeometry(12,14,24.2),P.core,r3wTRS(0,71,0),{glow:1})
  r3wAdd(b,new THREE.BoxGeometry(24.2,14,12),P.core,r3wTRS(0,71,0),{glow:1})
  for(const [x,z] of [[-12,-12],[12,-12],[-12,12],[12,12]])r3wAdd(b,new THREE.BoxGeometry(5,28,5),d,r3wTRS(x,71,z))
  for(const r of [0,Math.PI/2])r3wAdd(b,new THREE.BoxGeometry(1.6,26,25),d,r3wTRS(0,71,0,0,r,0))
  r3wAdd(b,new THREE.BoxGeometry(30,4,30),d,r3wTRS(0,86,0))
  r3wAdd(b,r3wRoof(4,38,22,9),P.roof,r3wTRS(0,87.5,0))
  r3wRidges(b,4,38,22,9,87.5,P.ridge,1.6)
  r3wAdd(b,new THREE.SphereGeometry(4,6,4),P.ridge,r3wTRS(0,111,0))
  r3wAdd(b,new THREE.ConeGeometry(2.4,7,6),P.ridge,r3wTRS(0,117,0))
  return b
 }},
 hlantern:{h:180,sway:0,fade:[80,190],shadow:'big',ink:1.1,cap:60,light:[38,96,0],glows:[[38,134,0,170,.8]],build(P,rnd,b){
  const w=P.wood
  r3wAdd(b,new THREE.BoxGeometry(18,10,18),P.stoneD,r3wTRS(0,5,0),{snow:P.snow})
  r3wAdd(b,new THREE.CylinderGeometry(3.4,4.4,176,6),w,r3wTRS(0,88,0))
  r3wAdd(b,new THREE.BoxGeometry(50,5,5),w,r3wTRS(20,170,0))
  r3wAdd(b,new THREE.BoxGeometry(28,3.5,3.5),w,r3wTRS(10,160,0,0,0,Math.PI/4))
  r3wAdd(b,new THREE.CylinderGeometry(.7,.7,12,4),'#1a1414',r3wTRS(38,162,0))
  r3wAdd(b,new THREE.CylinderGeometry(7,7,4,8),'#1e1a18',r3wTRS(38,154,0))
  r3wAdd(b,new THREE.SphereGeometry(13,10,7),P.paper,r3wTRS(38,135,0,0,0,0,[1,1.25,1]),{glow:.85})
  r3wAdd(b,new THREE.CylinderGeometry(6,6,3.5,8),'#1e1a18',r3wTRS(38,118,0))
  r3wAdd(b,new THREE.CylinderGeometry(1.2,2.6,13,6),P.lac,r3wTRS(38,110,0))
  return b
 }},
 // Iron fire brazier on a tripod (Ember Pass's lantern).
 brazier:{h:80,sway:0,fade:[60,150],shadow:'big',ink:1.2,flat:true,cap:60,light:[0,40,0],lightK:1.2,glows:[[0,76,0,230,.7]],build(P,rnd,b){
  const ir=P.iron
  r3wAdd(b,new THREE.CylinderGeometry(20,24,5,6),P.stoneD,r3wTRS(0,2.5,0))
  for(let i=0;i<3;i++){
   const a=i/3*6.28
   r3wSeg(b,Math.sin(a)*22,4,Math.cos(a)*22,Math.sin(a)*8,50,Math.cos(a)*8,3.2,ir)
  }
  r3wAdd(b,new THREE.TorusGeometry(13,1.6,4,8),ir,r3wTRS(0,30,0,Math.PI/2,0,0))
  r3wAdd(b,new THREE.CylinderGeometry(22,11,15,8),ir,r3wTRS(0,56,0))
  r3wAdd(b,new THREE.TorusGeometry(22,2,4,8),'#3a2a22',r3wTRS(0,63.5,0,Math.PI/2,0,0))
  r3wAdd(b,new THREE.CylinderGeometry(20,20,2,8),'#6a1c0c',r3wTRS(0,63,0),{glow:.7})
  // coals and flame tongues
  for(let i=0;i<6;i++){const a=i/6*6.28+rnd();r3wAdd(b,r3wBlob(rnd,.4,0),'#24100e',r3wTRS(Math.sin(a)*12,65,Math.cos(a)*12,0,0,0,[6,4,6]))}
  r3wAdd(b,new THREE.ConeGeometry(14,30,6),'#d2451e',r3wTRS(0,78,0),{glow:1.9})
  r3wAdd(b,new THREE.ConeGeometry(8,34,6),'#ff7a30',r3wTRS(4,82,2,0,1,0),{glow:1.9})
  r3wAdd(b,new THREE.ConeGeometry(5,22,5),'#ffb050',r3wTRS(-3,76,-2,0,2,0),{glow:1.9})
  return b
 }},
 rocks:{h:40,sway:0,fade:[0,1],shadow:'small',ink:1.2,flat:true,cap:200,build(P,rnd,b){
  const sn={snow:P.rtop,snowY:.8,jit:rnd}
  r3wAdd(b,r3wBlob(rnd,.38),P.rock,r3wTRS(0,10,0,0,0,0,[34,22,28]),sn)
  r3wAdd(b,r3wBlob(rnd,.4),P.rock,r3wTRS(30,5,12,0,1,0,[15,11,13]),sn)
  r3wAdd(b,r3wBlob(rnd,.4),P.rock,r3wTRS(-24,3,19,0,2,0,[10,8,9]),sn)
  return b
 }},
 boulder:{h:95,sway:0,fade:[60,150],shadow:'big',ink:1.4,flat:true,cap:60,build(P,rnd,b){
  const sn={snow:P.rtop,snowY:.82,jit:rnd}
  // A scholar rock: stacked, eroded blobs (footprint ~100).
  r3wAdd(b,r3wBlob(rnd,.45),P.rock,r3wTRS(0,24,0,0,0,.1,[30,30,24]),sn)
  r3wAdd(b,r3wBlob(rnd,.5),P.rock,r3wTRS(5,60,3,.2,1,-.2,[19,24,16]),sn)
  r3wAdd(b,r3wBlob(rnd,.5),P.rock,r3wTRS(-3,86,0,0,2,.3,[12,13,10]),sn)
  r3wAdd(b,r3wBlob(rnd,.4),P.rock,r3wTRS(26,6,15,0,1,0,[14,10,12]),sn)
  return b
 }},
 // Low wall segment along x: stone footing, plaster body, dark tiled coping (moon-gate disc on stage 2).
 wall:{h:80,sway:0,fade:[60,140],shadow:'big',ink:1.1,flat:true,cap:40,build(P,rnd,b){
  r3wAdd(b,new THREE.BoxGeometry(226,12,28),P.stoneD,r3wTRS(0,6,0),{snow:P.snow,snowY:.8})
  r3wAdd(b,new THREE.BoxGeometry(212,46,16),P.wall,r3wTRS(0,35,0),{jit:rnd})
  if(P.snow){r3wAdd(b,new THREE.CylinderGeometry(25,25,17,14),'#0e1226',r3wTRS(0,30,0,Math.PI/2,0,0))
   r3wAdd(b,new THREE.TorusGeometry(25,2.6,4,14),P.stone,r3wTRS(0,30,0))}
  else for(const x of [-62,62]){r3wAdd(b,new THREE.BoxGeometry(30,22,17),P.roof,r3wTRS(x,36,0));r3wAdd(b,new THREE.BoxGeometry(2,22,17.4),P.wood,r3wTRS(x,36,0));r3wAdd(b,new THREE.BoxGeometry(30,2,17.4),P.wood,r3wTRS(x,36,0))}
  r3wAdd(b,r3wRoof(4,22,13,3,196),P.roof,r3wTRS(0,58,0))
  r3wAdd(b,new THREE.BoxGeometry(204,3.4,3.4),P.ridge,r3wTRS(0,70.5,0))
  return b
 }},
 // Three-bay paifang: vermilion posts on stone drums, dark tiled roofs with upturned eaves, a gold-rimmed plaque.
 gate:{h:250,sway:0,fade:[110,240],shadow:'big',ink:1.3,flat:true,cap:12,build(P,rnd,b){
  const V=P.verm,R=P.roof
  for(const [x,H] of [[-150,160],[-55,206],[55,206],[150,160]]){
   r3wAdd(b,new THREE.BoxGeometry(24,16,24),P.stone,r3wTRS(x,8,0),{snow:P.snow,snowY:.8})
   r3wAdd(b,new THREE.BoxGeometry(10,22,40),P.stoneD,r3wTRS(x,11,0))
   r3wAdd(b,new THREE.CylinderGeometry(7,8,H,8),V,r3wTRS(x,H/2,0))
  }
  r3wAdd(b,new THREE.BoxGeometry(136,14,12),V,r3wTRS(0,172,0))
  r3wAdd(b,new THREE.BoxGeometry(124,9,10),V,r3wTRS(0,124,0))
  r3wAdd(b,new THREE.BoxGeometry(56,32,3),P.ridge,r3wTRS(0,148,0))
  r3wAdd(b,new THREE.BoxGeometry(50,26,4),R,r3wTRS(0,148,0))
  for(const sx of [-1,1]){
   r3wAdd(b,new THREE.BoxGeometry(100,11,10),V,r3wTRS(sx*102,132,0))
   r3wAdd(b,new THREE.BoxGeometry(100,7,9),V,r3wTRS(sx*102,96,0))
   r3wAdd(b,new THREE.BoxGeometry(104,8,22),P.wood,r3wTRS(sx*102,143,0))
   r3wAdd(b,r3wRoof(4,26,20,9,82),R,r3wTRS(sx*102,147,0))
   r3wRidges(b,4,26,20,9,147,P.ridge,1.8,82,sx*102,0)
  }
  r3wAdd(b,new THREE.BoxGeometry(146,9,26),P.wood,r3wTRS(0,207,0))
  r3wAdd(b,r3wRoof(4,32,26,12,118),R,r3wTRS(0,211,0))
  r3wRidges(b,4,32,26,12,211,P.ridge,2,118)
  return b
 }},
 // Hexagonal pavilion: stone platform, six vermilion columns, rails, a big upswept roof with gold hips.
 pavilion:{h:240,sway:0,fade:[140,280],shadow:'big',ink:1.3,flat:true,cap:10,build(P,rnd,b){
  const V=P.verm
  r3wAdd(b,new THREE.CylinderGeometry(96,102,12,6),P.stoneD,r3wTRS(0,6,0,0,Math.PI/6,0),{snow:P.snow,snowY:.8})
  r3wAdd(b,new THREE.CylinderGeometry(88,92,6,6),P.stone,r3wTRS(0,15,0,0,Math.PI/6,0),{snow:P.snow,snowY:.8})
  r3wAdd(b,new THREE.BoxGeometry(46,6,26),P.stone,r3wTRS(0,3,104))
  const cr=74
  for(let i=0;i<6;i++){
   const a=i/6*6.28,x=Math.sin(a)*cr,z=Math.cos(a)*cr,a2=(i+1)/6*6.28,x2=Math.sin(a2)*cr,z2=Math.cos(a2)*cr
   r3wAdd(b,new THREE.CylinderGeometry(5.5,6.5,128,8),V,r3wTRS(x,82,z))
   r3wSeg(b,x,140,z,x2,140,z2,8,P.wood)
   r3wSeg(b,x,132,z,x2,132,z2,4,V)
   if(i!==0&&i!==5){r3wSeg(b,x,44,z,x2,44,z2,4,V);r3wSeg(b,x,24,z,x2,24,z2,3,V)}
  }
  r3wAdd(b,new THREE.CylinderGeometry(30,30,6,6),P.stoneD,r3wTRS(0,21,0))
  r3wAdd(b,r3wRoof(6,128,70,24),P.roof,r3wTRS(0,144,0))
  r3wRidges(b,6,128,70,24,144,P.ridge,3)
  r3wAdd(b,new THREE.CylinderGeometry(7,9,8,8),P.ridge,r3wTRS(0,216,0))
  r3wAdd(b,new THREE.SphereGeometry(6.5,8,6),P.ridge,r3wTRS(0,225,0))
  r3wAdd(b,new THREE.ConeGeometry(3,14,6),P.ridge,r3wTRS(0,236,0))
  return b
 }},
 // Tattered war banner on a pole (Ember Pass).
 banner:{h:180,sway:9,fade:[90,190],shadow:'big',ink:1,cap:40,build(P,rnd,b){
  r3wAdd(b,new THREE.BoxGeometry(14,8,14),P.stoneD,r3wTRS(0,4,0))
  r3wAdd(b,new THREE.CylinderGeometry(2.2,3,176,6),P.wood,r3wTRS(0,88,0))
  r3wAdd(b,new THREE.BoxGeometry(52,3,3),P.wood,r3wTRS(23,168,0))
  r3wAdd(b,new THREE.SphereGeometry(4,6,4),P.gold,r3wTRS(0,180,0))
  r3wAdd(b,new THREE.BoxGeometry(44,70,1.6),'#8a2b22',r3wTRS(25,131,0,0,0,.04))
  r3wAdd(b,new THREE.BoxGeometry(12,16,1.6),'#8a2b22',r3wTRS(10,90,0,0,0,.15))
  r3wAdd(b,new THREE.BoxGeometry(14,11,1.6),'#7a241d',r3wTRS(38,92,0,0,0,-.2))
  r3wAdd(b,new THREE.BoxGeometry(18,18,1.8),'#1a0d0c',r3wTRS(25,140,0,0,0,.78))
  r3wAdd(b,new THREE.BoxGeometry(46,3,2),P.gold,r3wTRS(25,165,0))
  return b
 }},
 // Spear rack: two trestles, a crossbar and leaning spears.
 rack:{h:120,sway:0,fade:[60,140],shadow:'big',ink:1,cap:30,build(P,rnd,b){
  for(const x of [-34,34]){
   r3wSeg(b,x,0,-14,x,70,0,4,P.wood);r3wSeg(b,x,0,14,x,70,0,4,P.wood)
  }
  r3wAdd(b,new THREE.BoxGeometry(80,4,4),P.wood,r3wTRS(0,68,0))
  r3wAdd(b,new THREE.BoxGeometry(80,3,3),P.wood,r3wTRS(0,22,-8))
  for(let i=0;i<5;i++){
   const x=-28+i*14,lean=.18+rnd()*.12,L=118+rnd()*12
   const M=r3wTRS(x,0,-14,lean,0,(rnd()-.5)*.1)
   r3wAdd(b,new THREE.CylinderGeometry(1.2,1.4,L,5),'#4a2c1e',r3wMul(M,r3wTRS(0,L/2,0)))
   r3wAdd(b,new THREE.ConeGeometry(2.8,13,4),'#9a968a',r3wMul(M,r3wTRS(0,L+6,0)))
   r3wAdd(b,new THREE.ConeGeometry(3.2,8,5),'#8a2b22',r3wMul(M,r3wTRS(0,L-6,0,Math.PI,0,0)))
  }
  return b
 }},
 // Stone stele on a tortoise base with faintly glowing carved glyphs (Moon Shrine).
 stele:{h:140,sway:0,fade:[70,160],shadow:'big',ink:1.2,flat:true,cap:30,glows:[[0,80,10,150,.35]],build(P,rnd,b){
  r3wAdd(b,r3wBlob(rnd,.2,1),P.stoneD,r3wTRS(0,12,0,0,0,0,[30,15,40]))
  r3wAdd(b,r3wBlob(rnd,.2,0),P.stoneD,r3wTRS(0,12,40,0,0,0,[10,9,12]))
  r3wAdd(b,new THREE.BoxGeometry(46,104,14),P.stone,r3wTRS(0,76,0),{jit:rnd})
  r3wAdd(b,new THREE.BoxGeometry(40,96,14.6),P.stoneD,r3wTRS(0,74,0))
  r3wAdd(b,r3wRoof(4,30,14,4,26),P.roof,r3wTRS(0,128,0))
  for(const x of [-10,0,10])for(let k=0;k<6;k++)if(rnd()<.85)
   r3wAdd(b,new THREE.BoxGeometry(6,6,1.2),P.lantern,r3wTRS(x+(rnd()-.5)*2,110-k*11,7.6,0,0,(rnd()-.5)*.6),{glow:.8})
  return b
 }},
 // Bronze ding incense burner on three legs, smouldering sticks.
 incense:{h:70,sway:0,fade:[50,120],shadow:'big',ink:1.1,flat:true,cap:30,glows:[[0,60,0,70,.45]],build(P,rnd,b){
  const br='#4c5a4e'
  r3wAdd(b,new THREE.CylinderGeometry(30,32,5,8),P.stoneD,r3wTRS(0,2.5,0))
  for(let i=0;i<3;i++){const a=i/3*6.28;r3wSeg(b,Math.sin(a)*15,4,Math.cos(a)*15,Math.sin(a)*13,24,Math.cos(a)*13,4.5,br)}
  r3wAdd(b,new THREE.CylinderGeometry(22,17,22,8),br,r3wTRS(0,33,0))
  r3wAdd(b,new THREE.TorusGeometry(22,2,4,8),'#7d8a6a',r3wTRS(0,44,0,Math.PI/2,0,0))
  r3wAdd(b,new THREE.CylinderGeometry(20,20,1,8),'#7c776a',r3wTRS(0,43.5,0))
  for(const x of [-18,18])r3wAdd(b,new THREE.TorusGeometry(6,1.6,4,8,Math.PI),br,r3wTRS(x,46,0,0,Math.PI/2,0))
  for(let i=0;i<3;i++){
   const x=(i-1)*5,z=(rnd()-.5)*6,L=16+rnd()*6
   r3wAdd(b,new THREE.CylinderGeometry(.7,.7,L,4),'#7a2a22',r3wTRS(x,44+L/2,z))
   r3wAdd(b,new THREE.SphereGeometry(1.3,5,3),'#ff9a4a',r3wTRS(x,44+L,z),{glow:1})
  }
  return b
 }},
 // Shallow reflecting pool: stone rim, dark water, a moon-glint.
 pool:{h:6,sway:0,fade:[0,1],shadow:false,ink:0,flat:true,cap:30,build(P,rnd,b){
  r3wAdd(b,new THREE.CylinderGeometry(66,68,5,16),P.stoneD,r3wTRS(0,2.5,0,0,0,0,[1.25,1,.8]))
  r3wAdd(b,new THREE.CylinderGeometry(60,60,5.6,16),'#0f1630',r3wTRS(0,2.8,0,0,0,0,[1.25,1,.8]))
  r3wAdd(b,new THREE.CylinderGeometry(9,9,5.8,12),'#cfe0ff',r3wTRS(-14,2.9,-8,0,0,0,[1.4,1,.8]),{glow:.55})
  for(let i=0;i<3;i++){const a=rnd()*6.28;r3wAdd(b,new THREE.CylinderGeometry(7,7,6,7),'#2c4a4a',r3wTRS(Math.cos(a)*45,3,Math.sin(a)*28))}
  for(let i=0;i<5;i++){const a=rnd()*6.28;r3wAdd(b,r3wBlob(rnd,.4,0),P.rock,r3wTRS(Math.cos(a)*80,4,Math.sin(a)*52,0,rnd()*3,0,[9,6,8]),{snow:P.rtop,snowY:.8})}
  return b
 }},
 pine:{h:340,sway:4,fade:[130,320],shadow:'big',ink:1.3,cap:70,build(P,rnd,b){
  // pine
  // A bent ink-painting pine: trunk in three bent segments, flat foliage pads on short branches.
  let M=r3wTRS(0,0,0),y=0
  const segs=[[11,8.5,120,.16],[8.5,6,100,-.26],[6,3.5,90,.2]]
  const tops=[]
  for(const [r0,r1,h,tilt] of segs){
   const S=r3wMul(M,r3wTRS(0,0,0,0,0,tilt))
   r3wAdd(b,new THREE.CylinderGeometry(r1,r0,h,7),P.bark,r3wMul(S,r3wTRS(0,h/2,0)))
   M=r3wMul(S,r3wTRS(0,h,0))
   tops.push(M.clone())
  }
  const pads=[[0,1,-.9,70,1],[1,.4,1.1,60,1],[1,.9,2.6,55,.9],[2,.5,-.5,50,.85],[2,1,1.6,44,.8],[2,1,4,36,.7]]
  for(const [si,f,ang,len,s] of pads){
   const base=tops[si],back=segs[si][2]*(1-f)
   const B=r3wMul(base,r3wTRS(0,-back,0,0,ang,0))
   r3wAdd(b,new THREE.CylinderGeometry(2,3.4,len,5),P.bark,r3wMul(B,r3wTRS(len/2,4,0,0,0,-1.35)))
   const sn={snow:P.snow,snowY:.35,jit:rnd}
   r3wAdd(b,r3wBlob(rnd,.3),P.pine[0],r3wMul(B,r3wTRS(len,6,0,0,rnd()*3,0,[46*s,12*s,38*s])),sn)
   r3wAdd(b,r3wBlob(rnd,.3),P.pine[1],r3wMul(B,r3wTRS(len+8,13,4,0,rnd()*3,0,[34*s,10*s,28*s])),sn)
   r3wAdd(b,r3wBlob(rnd,.3),P.pine[2],r3wMul(B,r3wTRS(len+4,19,-3,0,rnd()*3,0,[20*s,7*s,17*s])),sn)
  }
  r3wAdd(b,r3wBlob(rnd,.3),P.pine[1],r3wMul(tops[2],r3wTRS(0,6,0,0,0,0,[34,13,30])),{snow:P.snow,snowY:.35})
  return b
 }},
 bloom:{h:220,sway:5,fade:[110,260],shadow:'big',ink:1.2,cap:60,build(P,rnd,b){
  // bloom
  r3wAdd(b,new THREE.CylinderGeometry(5.5,9,90,6),P.bark,r3wTRS(0,45,0,0,0,.08))
  const ends=[]
  for(let i=0;i<4;i++){
   const a=i/4*6.28+rnd()*.8,tilt=.55+rnd()*.35,len=60+rnd()*30
   const B=r3wMul(r3wTRS(-3,82,0,0,a,0),r3wTRS(0,0,0,0,0,-tilt))
   r3wAdd(b,new THREE.CylinderGeometry(2.2,4.5,len,5),P.bark,r3wMul(B,r3wTRS(0,len/2,0)))
   ends.push(r3wMul(B,r3wTRS(0,len,0)))
  }
  for(let i=0;i<ends.length;i++){
   for(let q=0;q<2;q++){
    const s=22+rnd()*16
    r3wAdd(b,r3wBlob(rnd,.35),P.bloom[(i+q)%3],r3wMul(ends[i],r3wTRS((rnd()-.5)*24,q*14,(rnd()-.5)*24,0,rnd()*3,0,[s,s*.8,s])),{jit:rnd})
   }
  }
  r3wAdd(b,r3wBlob(rnd,.35),P.bloom[1],r3wTRS(0,170,0,0,0,0,[40,30,40]),{jit:rnd})
  return b
 }},
 grass:{h:26,sway:3,fade:[0,1],shadow:false,ink:0,cap:900,build(P,rnd,b){
  // grass
  for(let i=0;i<7;i++){
   const a=i/7*6.28+rnd(),d=rnd()*7,h=14+rnd()*14
   r3wAdd(b,new THREE.ConeGeometry(1.8,h,3,1,true),P.grass[i%3],r3wTRS(Math.cos(a)*d,h/2-1,Math.sin(a)*d,Math.sin(a)*.35,0,-Math.cos(a)*.35))
  }
  return b
 }}
}

// ---------- materials (toon + world-space sway + dithered fade near the player + glow) ----------
const r3wBayer='const float r3wBy[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);\n'
function r3wVertPatch(sh,def,ink){
 sh.uniforms.uTime=r3w.uni.uTime
 sh.uniforms.uFocus=r3w.uni.uFocus
 sh.uniforms.uProp={value:new THREE.Vector4(def.sway||0,def.h||100,def.fade?def.fade[0]:0,def.fade?def.fade[1]:1)}
 sh.uniforms.uInk={value:def.ink||1}
 sh.vertexShader='attribute float glow;\nattribute vec3 inkN;\nuniform float uTime;\nuniform vec4 uFocus;\nuniform vec4 uProp;\nuniform float uInk;\nvarying float vFade;\nvarying float vGlow;\n'+
  sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 vec3 r3wO=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
 float r3wH=max(position.y,0.)/uProp.y;
 float r3wS=sin(uTime*1.5+r3wO.x*.011+r3wO.z*.007)+.45*sin(uTime*2.6+r3wO.z*.019+r3wO.x*.005);
 transformed.xz+=vec2(1.,.45)*r3wS*uProp.x*r3wH*r3wH;
 ${ink?'transformed+=inkN*uInk;if(glow<0.)transformed=vec3(0.);':''}
 vec2 r3wD=(r3wO.xz-uFocus.xy-vec2(0.,uProp.y*.33))*vec2(1.,.8);
 vFade=.2+.8*smoothstep(uProp.z,uProp.w,length(r3wD));
 if(glow<0.){float r3wFl=sin(uTime*3.7+position.x*.09+position.z*.07+r3wO.x*.013);transformed+=vec3(r3wFl*1.8,r3wFl*1.1,cos(uTime*3.1+position.y*.05+r3wO.z*.011)*1.5);}
 if(glow>1.){float r3wY=max(position.y-62.,0.)/30.;transformed.x+=sin(uTime*11.+position.y*.3+r3wO.x)*2.5*r3wY;transformed.z+=cos(uTime*8.3+position.y*.2+r3wO.z)*2.*r3wY;transformed.y+=(position.y-62.)*.14*sin(uTime*9.7+r3wO.z*.1+r3wO.x*.07);}
 vGlow=clamp(glow,0.,1.);`)
}
function r3wFragPatch(sh,glow){
 sh.fragmentShader='varying float vFade;\nvarying float vGlow;\n'+r3wBayer+
  sh.fragmentShader.replace('void main() {',`void main() {
 if(vFade<.995){ivec2 r3wQ=ivec2(mod(gl_FragCoord.xy,4.));if(vFade*16.<r3wBy[r3wQ.x+r3wQ.y*4]+.5)discard;}`)
 if(glow)sh.fragmentShader=sh.fragmentShader.replace('#include <output_fragment>',`#include <output_fragment>
 gl_FragColor.rgb=mix(gl_FragColor.rgb,vColor.rgb*1.25,vGlow);`)
}
function r3wPropMat(name,def){
 const m=new THREE.MeshToonMaterial({vertexColors:true,gradientMap:r3Ramp()})
 m.onBeforeCompile=sh=>{r3wVertPatch(sh,def,false);r3wFragPatch(sh,true)}
 m.customProgramCacheKey=()=>'r3wp'+name
 return m
}
function r3wInkMat(name,def){
 const m=new THREE.MeshBasicMaterial({color:new THREE.Color(r3w.ink),side:THREE.BackSide})
 m.onBeforeCompile=sh=>{r3wVertPatch(sh,def,true);r3wFragPatch(sh,false)}
 m.customProgramCacheKey=()=>'r3wi'+name
 return m
}

// ---------- ground ----------
// Draws fn(x, y) at the point and at its wrapped copies so the texture tiles seamlessly.
function r3wWrap(T,x,y,pad,fn){
 for(const ox of [0,-T,T])for(const oy of [0,-T,T]){
  if(ox&&(ox<0?x<T-pad:x>pad))continue
  if(oy&&(oy<0?y<T-pad:y>pad))continue
  fn(x+ox,y+oy)
 }
}
function r3wHsl(h,s,l,a){return 'hsla('+h+','+s+'%,'+l+'%,'+(a==null?1:a)+')'}
// stage = the built-in look to paint (0..2); seed = the real stage (pattern seed).
function r3wGroundCanvas(stage,px,seed){
 const T=r3wTile,cv=document.createElement('canvas');cv.width=cv.height=px
 const g=cv.getContext('2d'),rnd=r3wRng(9173+(seed==null?stage:seed)*31),k=px/T
 g.setTransform(k,0,0,k,0,0)
 let em=null
 if(stage===0){
  g.fillStyle='#132828';g.fillRect(0,0,T,T)
  // Running-bond courtyard paving.
  const rowH=64
  for(let y=0;y<T;y+=rowH){
   let x=rnd()*T,left=T
   while(left>0){
    let w=[96,112,128,144,160][rnd()*5|0]
    if(left-w<48)w=left
    const l=26+rnd()*7,hue=160+rnd()*14,sat=16+rnd()*9
    r3wWrap(T,x%T,y,200,(sx,sy)=>{
     g.fillStyle=r3wHsl(hue,sat,l);g.fillRect(sx+2,sy+2,w-4,rowH-4)
     g.fillStyle='rgba(220,236,205,.10)';g.fillRect(sx+2,sy+2,w-4,2)
     g.fillStyle='rgba(5,20,20,.22)';g.fillRect(sx+2,sy+rowH-5,w-4,3)
     if(rnd()<.18){g.fillStyle='rgba(10,30,28,.18)';g.beginPath();g.ellipse(sx+w*rnd(),sy+rowH*rnd(),10+rnd()*24,6+rnd()*10,0,0,7);g.fill()}
     if(rnd()<.12){g.strokeStyle='rgba(8,24,24,.45)';g.lineWidth=1;g.beginPath();let cx=sx+4+rnd()*(w-8),cy=sy+3;g.moveTo(cx,cy);for(let q=0;q<4;q++){cx+=(rnd()-.5)*16;cy+=(rowH-6)/4;g.lineTo(cx,cy)}g.stroke()}
    })
    x+=w;left-=w
   }
  }
  // moss tufts along joints
  for(let i=0;i<900;i++){
   const x=rnd()*T,y=Math.round(rnd()*T/64)*64+(rnd()-.5)*4
   r3wWrap(T,x,y,30,(sx,sy)=>{g.fillStyle=['rgba(70,110,64,.5)','rgba(52,86,58,.55)','rgba(98,132,78,.4)'][i%3];g.beginPath();g.ellipse(sx,sy,3+rnd()*9,1.5+rnd()*2.5,0,0,7);g.fill()})
  }
  // fallen bamboo leaves
  for(let i=0;i<260;i++){
   const x=rnd()*T,y=rnd()*T,a=rnd()*6.28
   r3wWrap(T,x,y,20,(sx,sy)=>{g.fillStyle=['rgba(150,160,90,.55)','rgba(120,140,80,.5)','rgba(170,140,80,.45)'][i%3];g.beginPath();g.ellipse(sx,sy,7,1.8,a,0,7);g.fill()})
  }
 }else if(stage===2){
  g.fillStyle='#14152a';g.fillRect(0,0,T,T)
  const S=128
  for(let y=0;y<T;y+=S)for(let x=0;x<T;x+=S){
   const split=rnd(),parts=split<.3?[[0,0,S,S/2],[0,S/2,S,S/2]]:split<.55?[[0,0,S/2,S],[S/2,0,S/2,S]]:[[0,0,S,S]]
   for(const [ox,oy,w,h] of parts){
    const l=25+rnd()*8,hue=222+rnd()*10,sat=12+rnd()*10
    g.fillStyle=r3wHsl(hue,sat,l);g.fillRect(x+ox+2.5,y+oy+2.5,w-5,h-5)
    g.fillStyle='rgba(210,222,255,.10)';g.fillRect(x+ox+2.5,y+oy+2.5,w-5,2)
    g.fillStyle='rgba(4,6,20,.25)';g.fillRect(x+ox+2.5,y+oy+h-5.5,w-5,3)
    if(rnd()<.25){g.strokeStyle='rgba(8,10,26,.5)';g.lineWidth=1.2;g.beginPath();let cx=x+ox+4+rnd()*(w-8),cy=y+oy+3;g.moveTo(cx,cy);for(let q=0;q<5;q++){cx+=(rnd()-.5)*18;cy+=(h-6)/5;g.lineTo(cx,cy)}g.stroke()}
    if(rnd()<.2){g.fillStyle='rgba(190,205,240,.08)';g.beginPath();g.ellipse(x+ox+w*rnd(),y+oy+h*rnd(),14+rnd()*20,8+rnd()*10,0,0,7);g.fill()}
   }
  }
  // frost crystals in the joints
  for(let i=0;i<1600;i++){
   const onX=rnd()<.5,x=onX?rnd()*T:Math.round(rnd()*T/S*2)*S/2,y=onX?Math.round(rnd()*T/S*2)*S/2:rnd()*T
   r3wWrap(T,x,y,20,(sx,sy)=>{g.fillStyle='rgba(220,232,255,'+(.15+rnd()*.3)+')';g.fillRect(sx-rnd()*6,sy-1.5,2+rnd()*8,2+rnd()*2)})
  }
  for(let i=0;i<140;i++){
   const x=rnd()*T,y=rnd()*T,a=rnd()*6.28
   r3wWrap(T,x,y,20,(sx,sy)=>{g.fillStyle='rgba(235,240,255,.55)';g.beginPath();g.ellipse(sx,sy,3.2,2,a,0,7);g.fill()})
  }
 }else{
  // Cracked basalt (Voronoi plates) with glowing fissures on some cracks; fissures go to the emissive map.
  const R=Math.min(1024,px),n=14,cell=T/n,pts=new Float32Array(n*n*2),ids=new Float32Array(n*n)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const q=j*n+i;pts[q*2]=(i+.15+rnd()*.7)*cell;pts[q*2+1]=(j+.15+rnd()*.7)*cell;ids[q]=rnd()}
  const img=new ImageData(R,R),emImg=new ImageData(R,R),d=img.data,e=emImg.data,u=T/R
  for(let py=0;py<R;py++)for(let px2=0;px2<R;px2++){
   const wx=(px2+.5)*u,wy=(py+.5)*u,ci=Math.floor(wx/cell),cj=Math.floor(wy/cell)
   let f1=1e9,f2=1e9,i1=0,i2=0
   for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){
    const ii=((ci+di)%n+n)%n,jj=((cj+dj)%n+n)%n,q=jj*n+ii
    // pts live in the base tile; shift by the wrapped offset
    const sx=pts[q*2]+((ci+di)-ii)*cell-wx,sy=pts[q*2+1]+((cj+dj)-jj)*cell-wy
    const dd=sx*sx+sy*sy
    if(dd<f1){f2=f1;i2=i1;f1=dd;i1=q}else if(dd<f2){f2=dd;i2=q}
   }
   const edge=Math.sqrt(f2)-Math.sqrt(f1),v=ids[i1],o=(py*R+px2)*4
   let l=.27+v*.09-Math.sqrt(f1)/cell*.05
   const crack=edge<2.2?.32:edge<4?.68:1
   let r=l*1.12*crack,gg=l*.9*crack,bb=l*.84*crack
   // ~15% of the cracks glow, in clusters (a tileable low-frequency field); the rest stay dark
   const cl=.5+.5*Math.sin(wx/T*6.2832*2+1.3)*Math.sin(wy/T*6.2832*3+.4)+.25*Math.sin((wx+wy)/T*6.2832*1)
   const hot=((ids[i1]*7.31+ids[i2]*7.31)%1)<.42&&cl>.78
   if(hot&&edge<5){const k2=Math.pow(1-edge/5,2.2);e[o]=255*k2;e[o+1]=200*k2*k2+40*k2;e[o+2]=120*k2*k2}
   if(hot&&edge<2.2){r=.3;gg=.08;bb=.04}
   d[o]=Math.min(255,r*255);d[o+1]=Math.min(255,gg*255);d[o+2]=Math.min(255,bb*255);d[o+3]=255
   e[o+3]=255
  }
  const tmp=document.createElement('canvas');tmp.width=tmp.height=R
  tmp.getContext('2d').putImageData(img,0,0)
  g.setTransform(1,0,0,1,0,0);g.imageSmoothingEnabled=true;g.drawImage(tmp,0,0,px,px);g.setTransform(k,0,0,k,0,0)
  const ec=document.createElement('canvas');ec.width=ec.height=R
  ec.getContext('2d').putImageData(emImg,0,0)
  em=ec
  // ash speckle and pumice grit
  for(let i=0;i<5000;i++){
   const x=rnd()*T,y=rnd()*T
   g.fillStyle=rnd()<.6?'rgba(150,130,120,.18)':'rgba(10,4,4,.3)';g.fillRect(x,y,1+rnd()*3,1+rnd()*2)
  }
  for(let i=0;i<120;i++){
   const x=rnd()*T,y=rnd()*T
   r3wWrap(T,x,y,20,(sx,sy)=>{g.fillStyle='rgba(30,18,16,.8)';g.beginPath();g.ellipse(sx,sy,2+rnd()*4,1.5+rnd()*3,rnd()*3,0,7);g.fill()})
  }
 }
 // fine grain over everything (like makeCourt's)
 for(let i=0;i<14000;i++){
  g.fillStyle=rnd()<.5?'rgba(211,224,189,.05)':'rgba(10,20,20,.10)';g.fillRect(rnd()*T,rnd()*T,rnd()*6,1+rnd()*1.5)
 }
 return {cv,em}
}
function r3wTex(cv){
 const t=new THREE.CanvasTexture(cv)
 t.wrapS=t.wrapT=THREE.RepeatWrapping
 t.encoding=THREE.sRGBEncoding
 t.anisotropy=8
 return t
}
function r3wGroundMat(stage,map,em){
 const W=r3w.W||r3wStageWorld(stage),pt=W.patch
 const m=new THREE.MeshLambertMaterial({map,emissiveMap:em||null,emissive:new THREE.Color(em?W.emCol:'#000000'),emissiveIntensity:em?1:0})
 m.onBeforeCompile=sh=>{
  sh.uniforms.uTime=r3w.uni.uTime
  sh.uniforms.uTile={value:r3wTile}
  sh.uniforms.uPatch={value:new THREE.Color(pt.col)}
  sh.uniforms.uPatchK={value:new THREE.Vector4(pt.th,pt.soft,pt.str,0)}
  sh.uniforms.uDark={value:new THREE.Color(pt.dark)}
  sh.uniforms.uGrade={value:new THREE.Vector4().fromArray(W.grade)}
  sh.uniforms.uPool=r3w.uni.uPool
  sh.uniforms.uPoolCol=r3w.uni.uPoolCol
  sh.vertexShader='varying vec3 vWPos;\n'+sh.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n vWPos=(modelMatrix*vec4(transformed,1.)).xyz;')
  sh.fragmentShader=`varying vec3 vWPos;
uniform float uTime;uniform float uTile;uniform vec3 uPatch;uniform vec4 uPatchK;uniform vec3 uDark;uniform vec4 uGrade;
uniform vec4 uPool[${r3wPoolN}];uniform vec3 uPoolCol;
vec3 r3wEmK=vec3(0.);
float r3wH(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float r3wN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(r3wH(i),r3wH(i+vec2(1,0)),f.x),mix(r3wH(i+vec2(0,1)),r3wH(i+vec2(1,1)),f.x),f.y);}
float r3wF(vec2 p){return .55*r3wN(p)+.3*r3wN(p*2.07+7.1)+.15*r3wN(p*4.13-3.7);}
`+sh.fragmentShader.replace('#include <map_fragment>',`
 vec2 r3wUv=vWPos.xz/uTile;
 vec4 r3wT=texture2D(map,r3wUv);
 float r3wM1=r3wF(vWPos.xz*.0014);
 float r3wM2=r3wF(vWPos.xz*.0042+13.7);
 float r3wL=dot(r3wT.rgb,vec3(.3,.59,.11));
 r3wT.rgb*=.82+.32*r3wM1;
 r3wT.rgb=mix(r3wT.rgb,uDark,smoothstep(.62,.8,r3wF(vWPos.xz*.0021-5.3))*.35);
 float r3wP=smoothstep(uPatchK.x,uPatchK.x+uPatchK.y,r3wM2*.72+r3wM1*.28+(.08-r3wL)*1.4);
 r3wT.rgb=mix(r3wT.rgb,uPatch*(.9+.2*r3wN(vWPos.xz*.05)),r3wP*uPatchK.z);
 diffuseColor*=r3wT;`).replace('#include <emissivemap_fragment>',`
 #ifdef USE_EMISSIVEMAP
 r3wEmK=totalEmissiveRadiance*texture2D(emissiveMap,r3wUv).rgb*(1.-r3wP*.9)*(.7+.3*sin(uTime*1.9+r3wM2*24.));
 totalEmissiveRadiance=vec3(0.);
 #endif`).replace('#include <output_fragment>',`#include <output_fragment>
 gl_FragColor.rgb=mix(vec3(dot(gl_FragColor.rgb,vec3(.3,.59,.11))),gl_FragColor.rgb,uGrade.w)*uGrade.rgb+r3wEmK;
 float r3wPl=0.;
 for(int i=0;i<${r3wPoolN};i++){vec2 r3wQ=(vWPos.xz-uPool[i].xy)/uPool[i].z;float r3wE=max(0.,1.-dot(r3wQ,r3wQ));r3wPl+=uPool[i].w*r3wE*r3wE;}
 gl_FragColor.rgb+=(diffuseColor.rgb*1.6+.025)*uPoolCol*min(r3wPl,1.4);`)
 }
 m.customProgramCacheKey=()=>'r3wground'+(em?'e':'')+stage
 return m
}
// The stage's centre emblem (from land.js makeCourt): rings, eight trigrams and 道 / 火 / 月, as a ground decal.
function r3wEmblem(stage){
 const px=1024,cv=document.createElement('canvas');cv.width=cv.height=px
 const g=cv.getContext('2d'),R=180,k=px/(2*R),W=r3w.W||r3wStageWorld(stage)
 g.setTransform(k,0,0,k,px/2,px/2)
 const gold=W.gold
 // carved stone medallion
 g.fillStyle=W.disc
 g.beginPath();g.arc(0,0,158,0,7);g.fill()
 g.strokeStyle=gold;g.globalAlpha=.75
 for(const [radius,lw] of [[116,2.4],[123,1.4],[146,1.4],[152,3.2]]){g.lineWidth=lw;g.beginPath();g.arc(0,0,radius,0,7);g.stroke()}
 g.fillStyle=gold
 for(let i=0;i<8;i++){
  g.rotate(Math.PI/4)
  for(let j=0;j<3;j++){
   g.fillRect(-24,85+j*8,20,4.4);g.fillRect(4,85+j*8,20,4.4)
   if(i&(1<<j))g.fillRect(-4,85+j*8,8,4.4)
  }
 }
 g.globalAlpha=.9;g.font='bold 74px serif';g.textAlign='center';g.textBaseline='middle'
 g.fillText(W.glyph,0,4)
 const tex=new THREE.CanvasTexture(cv);tex.encoding=THREE.sRGBEncoding;tex.anisotropy=8
 const m=new THREE.MeshLambertMaterial({map:tex,transparent:true,depthWrite:false,emissive:new THREE.Color(gold),emissiveMap:tex,emissiveIntensity:.35,
  polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2*R,2*R),m)
 mesh.rotation.x=-Math.PI/2;mesh.position.set(0,.3,0);mesh.receiveShadow=true;mesh.renderOrder=0
 return mesh
}

// ---------- glow billboards (one draw call for every lantern / brazier glow) ----------
function r3wGlowMesh(cap){
 const base=new THREE.PlaneGeometry(1,1),g=new THREE.InstancedBufferGeometry()
 g.index=base.index;g.setAttribute('position',base.attributes.position)
 base.dispose() // only its buffers are reused (the plane itself is never rendered)
 g.setAttribute('iPos',new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4))
 g.setAttribute('iCol',new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4))
 g.instanceCount=0
 const m=new THREE.ShaderMaterial({
  uniforms:{uTime:r3w.uni.uTime,uFog:r3w.uni.uFog},
  vertexShader:`attribute vec4 iPos;attribute vec4 iCol;uniform float uTime;uniform vec2 uFog;varying vec2 vUv;varying vec3 vCol;
void main(){
 vUv=position.xy+.5;
 float f=.86+.14*sin(uTime*7.3+iCol.a*17.)*sin(uTime*3.1+iCol.a*5.);
 vec4 mv=modelViewMatrix*vec4(iPos.xyz,1.);
 mv.xyz+=normalize(-mv.xyz)*min(iPos.w*.05,12.);
 mv.xy+=position.xy*iPos.w*f;
 gl_Position=projectionMatrix*mv;
 vCol=iCol.rgb*f*(1.-smoothstep(uFog.x,uFog.y,-mv.z));
}`,
  // soft halo (peak ~.55 of the lantern colour) + a small whitish core; no hard edge
  fragmentShader:`varying vec2 vUv;varying vec3 vCol;
void main(){float d=length(vUv-.5)*2.;if(d>=1.)discard;float h=pow(1.-d,2.4)*.55,k=exp(-d*d*40.)*.3;
 gl_FragColor=vec4(vCol*h+mix(vCol,vec3(1.),.3)*k,1.);}`,
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending})
 const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=3
 return mesh
}

// ---------- placement: 960-unit tiles, like the 2D court ----------
// Each tile has 4 lantern slots at (+-358, +-234) from its centre (where makeCourt drew its lanterns) and owns the
// garden "island" around its (+,+) corner. Islands hold everything tall; the avenues between them stay open
// paving (grass tufts and pebbles only), so the play area stays readable wherever the hero roams.
// Items are flat arrays per tile: [type, x, z, rotY, scale, scaleY, tint, ...] (7 numbers each).
function r3wPut(out,t,x,z,rot,s,sy,tint){out.push(t,x,z,rot,s,sy==null?s:sy,tint==null?1:tint)}
const r3wStageTypes=[
 ['bamboo','slantern','hlantern','rocks','boulder','pine','bloom','grass','wall','gate','pavilion'],
 ['brazier','slantern','rocks','boulder','pine','bloom','grass','wall','gate','pavilion','banner','rack'],
 ['bamboo','slantern','rocks','boulder','pine','bloom','grass','wall','gate','pavilion','stele','incense','pool']
]
function r3wFill(stage,ti,tj){
 const out=[],rnd=r3wRng(r3wHash(ti,tj,stage*7+3)),T=r3w.byName,C=r3wChunk,cx=ti*C,cz=tj*C
 const dens=r3w.quality==='low'?.55:r3w.quality==='medium'?.8:1,spawn=ti===0&&tj===0
 // terrain on (wave 8): only walk-through dressing here; every solid-looking prop comes from terrain.js (r3terrain.js)
 const terOn=typeof ter!=='undefined'&&ter.on&&typeof r3terKeep==='function'
 const put=(n,x,z,rot,s,sy,tint)=>{if(T[n]&&!(terOn&&!r3terKeep(n,s)))r3wPut(out,T[n].idx,x,z,rot,s,sy,tint)}
 const tuft=(x,z,rad,n)=>{for(let i=0;i<n*dens;i++){const a=rnd()*6.28,d=Math.sqrt(rnd())*rad;put('grass',x+Math.cos(a)*d,z+Math.sin(a)*d,rnd()*6.28,.75+rnd()*.6,.6+rnd()*.7,.85+rnd()*.3)}}
 const W=r3w.W,lamp=W?W.lamp:stage===1?'brazier':'slantern'
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const j=spawn?0:1
  if(spawn||rnd()<.6)put(lamp,cx+sx*358+j*(rnd()-.5)*30,cz+sz*234+j*(rnd()-.5)*24,(rnd()-.5)*.3,spawn?1:.9+rnd()*.2)
  tuft(cx+sx*(372+rnd()*30),cz+sz*262,36,2+rnd()*3)
 }
 // avenue scatter: a few grass tufts and pebbles, never on the tile centre (where the emblem may be)
 for(let i=0;i<5;i++){
  const x=cx+(rnd()-.5)*C,z=cz+(rnd()-.5)*C
  if(Math.hypot(x-cx,z-cz)>230&&rnd()<.55)tuft(x,z,22,2+rnd()*2)
 }
 for(let i=0;i<2;i++){
  const x=cx+(rnd()-.5)*C,z=cz+(rnd()-.5)*C
  if(Math.hypot(x-cx,z-cz)>230&&rnd()<.45)put('rocks',x,z,rnd()*6.28,.3+rnd()*.25,.25+rnd()*.2)
 }
 // A paifang across the avenue on the far side of the spawn tile, rarely elsewhere.
 if(spawn)put('gate',cx,cz-480,0,1)
 else if(rnd()<.1)put('gate',cx,cz+480,0,.9+rnd()*.15)
 if(W&&W.island){
  // Stage art places its own island: ctx.put(name,x,z,rotY,scale,scaleY,tint), ctx.tuft(x,z,radius,n), ctx.rnd().
  try{W.island({stage,ix:cx+480,iz:cz+480,ti,tj,rnd,put,tuft,quality:r3w.quality})}
  catch(err){if(!r3w.islandErr){r3w.islandErr=1;console.error('r3w stage island',err)}}
 }else r3wIsland(W?W.base:stage,cx+480,cz+480,rnd,put,tuft,ti,tj)
 return out
}
// One garden island centred on a tile corner. Bounds about x +-150, z +-250. Tall things sit at the back (-z).
function r3wIsland(stage,ix,iz,rnd,put,tuft,ti,tj){
 const roll=rnd(),R=()=>rnd()*6.28,J=k=>(rnd()-.5)*k
 const grove=(n,zb)=>{for(let i=0;i<n;i++){const a=R(),d=Math.sqrt(rnd());put('bamboo',ix+Math.cos(a)*d*120,iz+(zb||0)+Math.sin(a)*d*190,R(),.85+rnd()*.3,.8+rnd()*.35,.85+rnd()*.3)}}
 if(stage===0){
  if(roll<.38){grove(5+(rnd()*5|0),-20);put('rocks',ix+J(160),iz+190+J(40),R(),.7+rnd()*.4);tuft(ix,iz,170,16)}
  else if(roll<.58){put('bloom',ix+J(60),iz-90,R(),.9+rnd()*.25);put('boulder',ix+50+J(30),iz+30,R(),.8+rnd()*.3);put('rocks',ix-60,iz+140,R(),.7+rnd()*.3)
   put('wall',ix,iz+215,0,1);tuft(ix,iz,160,14)}
  else if(roll<.72){put('pine',ix-30+J(30),iz-110,R(),.95+rnd()*.15);put('pine',ix+60,iz+30,R(),.75+rnd()*.15);put('rocks',ix-40,iz+150,R(),.8);tuft(ix,iz,150,12)}
  else if(roll<.84){put('pavilion',ix,iz-20,(rnd()*6|0)*Math.PI/3,.95);grove(3,-250);tuft(ix,iz+40,200,12)}
  else{put('wall',ix,iz-100,Math.PI/2,1);put('wall',ix,iz+100,Math.PI/2,1);put('hlantern',ix-70,iz-30,Math.PI,1);put('hlantern',ix+70,iz+60,0,1);grove(3,-170);tuft(ix,iz,160,12)}
 }else if(stage===1){
  if(roll<.3){const n=2+(rnd()*3|0);for(let i=0;i<n;i++)put(rnd()<.45?'boulder':'rocks',ix+J(240),iz+J(400),R(),.8+rnd()*.5);tuft(ix,iz,160,10)}
  else if(roll<.55){put('bloom',ix+J(50),iz-80,R(),.9+rnd()*.25);put('boulder',ix+60,iz+50,R(),.8+rnd()*.3);put('rocks',ix-60,iz+140,R(),.7+rnd()*.3);tuft(ix,iz,150,10)}
  else if(roll<.75){put('wall',ix,iz-80,Math.PI/2+J(.3),1,.7+rnd()*.4);put('banner',ix-60,iz-160,R(),1);put('banner',ix+70,iz+20,R(),.9);put('rack',ix+10,iz+140,J(.6),1);put('rocks',ix-70,iz+80,R(),.6)}
  else if(roll<.9){put('pine',ix-20,iz-100,R(),.9+rnd()*.2);put('boulder',ix+60,iz+60,R(),.8);tuft(ix,iz,140,8)}
  else{put('pavilion',ix,iz-20,(rnd()*6|0)*Math.PI/3,.95);put('rocks',ix+80,iz+200,R(),.8)}
 }else{
  if(roll<.25){put('stele',ix,iz-110,J(.3),1);put('incense',ix,iz+40,R(),1);put('bloom',ix-80,iz-200,R(),.85);tuft(ix,iz,150,8)}
  else if(roll<.48){put('bloom',ix+J(40),iz-90,R(),.9+rnd()*.25);put('pool',ix+20,iz+90,R(),1);put('boulder',ix-70,iz+10,R(),.8);tuft(ix,iz,150,8)}
  else if(roll<.62){put('pine',ix-20,iz-110,R(),.95+rnd()*.15);put('rocks',ix+50,iz+60,R(),.8);put('pool',ix-10,iz+150,R(),.7);tuft(ix,iz,140,8)}
  else if(roll<.78){put('wall',ix,iz-60,Math.PI/2,1,1,1);put('stele',ix+70,iz+120,J(.4),.8);grove(3,-200);tuft(ix,iz,150,8)}
  else if(roll<.9){put('pavilion',ix,iz-20,(rnd()*6|0)*Math.PI/3,.95);put('pool',ix,iz+190,R(),.8)}
  else{grove(4+(rnd()*3|0),-30);put('incense',ix+20,iz+170,R(),.9);tuft(ix,iz,150,8)}
 }
}
function r3wChunkItems(ci,cj){
 const key=ci*100003+cj
 let it=r3w.cache.get(key)
 if(!it){
  if(r3w.cache.size>200)r3w.cache.clear()
  it=r3wFill(r3w.stage,ci,cj);r3w.cache.set(key,it)
 }
 return it
}
const r3wDummy={m:null,c:null,v:null}
let r3wPlazaCache=null
function r3wRebuild(i0,i1,j0,j1){
 const types=r3w.types
 for(const t of types)t.count=0
 const M=r3wDummy.m,C=r3wDummy.c,V=r3wDummy.v,Q=r3wTmpQ,S=r3wTmpS,P=r3wTmpP,E=r3wTmpE
 let lc=0,gn=0
 const lcA=r3w.lc,glow=r3w.glow,gp=glow.geometry.attributes.iPos,gc=glow.geometry.attributes.iCol
 const gpa=gp.array,gca=gc.array,gcap=gp.count,lan=r3w.lanternRGB
 for(let cj=j0;cj<=j1;cj++)for(let ci=i0;ci<=i1;ci++){
  const it=r3wChunkItems(ci,cj)
  for(let q=0;q<it.length;q+=7){
   const t=types[it[q]]
   if(!t||t.count>=t.cap)continue
   const x=it[q+1],z=it[q+2],rot=it[q+3],s=it[q+4],sy=it[q+5],tint=it[q+6]
   E.set(0,rot,0);Q.setFromEuler(E);S.set(s,sy,s);P.set(x,0,z)
   M.compose(P,Q,S)
   t.mesh.setMatrixAt(t.count,M)
   C.setRGB(tint,tint,tint);t.mesh.setColorAt(t.count,C)
   t.count++
   const d=t.def
   if(d.light&&lc<512){
    V.set(d.light[0],d.light[1],d.light[2]).applyMatrix4(M)
    lcA[lc*4]=V.x;lcA[lc*4+1]=V.y;lcA[lc*4+2]=V.z;lcA[lc*4+3]=d.lightK||1;lc++
   }
   if(d.glows)for(const gl of d.glows){
    if(gn>=gcap)break
    V.set(gl[0],gl[1],gl[2]).applyMatrix4(M)
    gpa[gn*4]=V.x;gpa[gn*4+1]=V.y;gpa[gn*4+2]=V.z;gpa[gn*4+3]=gl[3]*s
    const k=gl[4];gca[gn*4]=lan[0]*k;gca[gn*4+1]=lan[1]*k;gca[gn*4+2]=lan[2]*k;gca[gn*4+3]=(x*.37+z*.71)%7
    gn++
   }
  }
 }
 for(const t of types){
  t.mesh.count=t.count;t.mesh.instanceMatrix.needsUpdate=true
  if(t.mesh.instanceColor)t.mesh.instanceColor.needsUpdate=true
  if(t.ink)t.ink.count=t.count
  t.mesh.visible=t.count>0;if(t.ink)t.ink.visible=t.count>0 // no empty instanced draws (types terrain removed)
 }
 r3w.lcN=lc
 glow.geometry.instanceCount=gn;gp.needsUpdate=true;gc.needsUpdate=true
 r3w.glowN=gn
}

// ---------- layer ----------
function r3wBuild(stage){
 const W=r3w.W=r3wStageWorld(stage)
 const P=Object.assign({},W.pal,{lantern:W.lantern,core:W.core})
 r3w.stage=stage;r3w.quality=r3Gfx.quality||'high'
 r3w.ink=P.ink||'#0b1719'
 const low=r3w.quality==='low',shadows=!!r3Gfx.shadows&&!low
 const group=new THREE.Group();group.name='r3world'
 r3w.group=group;r3w.types=[];r3w.byName={};r3w.cache.clear();r3wPlazaCache=null
 // ground
 const px=low?1024:2048,{cv,em}=r3wStageGround(W,stage,px)
 r3w.groundTex=r3wTex(cv);r3w.groundEm=em?r3wTex(em):null
 // Keep the separate emissive map and the shader's world-space variation.
 const tex=r3w.groundTex
 const applyPainting=()=>{
  if(tex!==r3w.groundTex||!courtPaintingUsable())return
  paintGround(cv.getContext('2d'),stage,px)
  tex.needsUpdate=true
 }
 if(courtPainting.complete)applyPainting()
 else courtPainting.addEventListener('load',applyPainting,{once:true})
 if(r3w.groundEm)r3w.groundEm.encoding=THREE.sRGBEncoding
 r3w.groundMat=r3wGroundMat(stage,r3w.groundTex,r3w.groundEm)
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(9000,9000),r3w.groundMat)
 ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;ground.renderOrder=-1
 r3w.ground=ground;group.add(ground)
 r3w.decal=r3wEmblem(stage);group.add(r3w.decal)
 // props
 r3w.uni.uPoolCol.value.set(P.lantern).multiplyScalar(W.poolK)
 const lc=new THREE.Color(P.lantern).convertLinearToSRGB()
 r3w.lanternRGB=[lc.r,lc.g,lc.b]
 for(const name of W.props?W.types:[]){
  const def=(W.defs&&W.defs[name])||r3wDefs[name]
  if(!def)continue
  const rnd=r3wRng(r3wHash(stage,name.length,name.charCodeAt(0)))
  const geo=r3wGeo(def.build(P,rnd,r3wB(def.flat)))
  const cap=Math.ceil(def.cap*(low?.6:1))
  const mesh=new THREE.InstancedMesh(geo,r3wPropMat(name,def),cap)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.setColorAt(0,new THREE.Color(1,1,1))
  mesh.count=0;mesh.frustumCulled=false
  mesh.castShadow=shadows&&(def.shadow==='big'||(def.shadow==='small'&&r3w.quality==='high'))
  mesh.receiveShadow=shadows&&def.shadow==='big'
  group.add(mesh)
  let ink=null
  if(def.ink&&!(low&&def.shadow!=='big')){
   ink=new THREE.InstancedMesh(geo,r3wInkMat(name,def),cap)
   ink.instanceMatrix=mesh.instanceMatrix
   ink.count=0;ink.frustumCulled=false
   group.add(ink)
  }
  const t={name,def,mesh,ink,cap,count:0,idx:r3w.types.length}
  r3w.types.push(t);r3w.byName[name]=t
 }
 r3w.glow=r3wGlowMesh(600);group.add(r3w.glow)
 // real lights for the nearest lanterns
 const nL=low?0:r3w.quality==='medium'?4:6
 r3w.lights=[]
 for(let i=0;i<nL;i++){
  const l=new THREE.PointLight(new THREE.Color(P.lantern),0,330,2)
  r3w.lightI=W.lightI
  r3w.lights.push(l);group.add(l)
 }
 r3w.i0=1e9
 r3w.built=true
 r3wPieceBuild(W,stage,P)
}
// Ground texture: the stage art's painter (world.ground) or the base stage's paving, colour-shifted for derived stages.
function r3wStageGround(W,stage,px){
 if(W.ground){
  try{
   const T=r3wTile,cv=document.createElement('canvas');cv.width=cv.height=px
   const g=cv.getContext('2d');g.setTransform(px/T,0,0,px/T,0,0)
   const em=W.ground(g,T,r3wRng(9173+stage*31),{stage,px,pal:W.pal,wrap:r3wWrap,hsl:r3wHsl})
   return {cv,em:em&&em.getContext?em:null}
  }catch(err){console.error('r3w stage ground',err)}
 }
 const out=r3wGroundCanvas(W.base,px,stage)
 if(W.shift&&stage>2){
  const sh=W.shift,f='hue-rotate('+(sh.h||0)+'deg) saturate('+(sh.s==null?1:sh.s)+') brightness('+(sh.l==null?1:sh.l)+')'
  for(const k of ['cv','em'])if(out[k]){
   const src=out[k],cv=document.createElement('canvas');cv.width=src.width;cv.height=src.height
   const g=cv.getContext('2d');g.filter=f;g.drawImage(src,0,0);out[k]=cv
  }
 }
 return out
}
// Stage set pieces: art.build(ctx) → {object?, update?(t,dt), dispose?()} (SPEC3D Wave 7). Its objects live in their
// own group (r3w.piece.group) that is freed with r3Dispose after the art's own dispose().
function r3wPieceBuild(W,stage,P){
 r3w.piece=null
 const a=r3wStageArt(stage)
 if(!a||typeof a.build!=='function')return
 const group=new THREE.Group();group.name='r3stage'+stage
 r3w.group.add(group)
 try{
  const res=a.build({stage,base:W.base,quality:r3w.quality,shadows:!!r3Gfx.shadows&&r3w.quality!=='low',group,scene:r3Scene,
   pal:P,world:W,rng:r3wRng,hash:r3wHash,chunk:r3wChunk,toon:r3Toon,inkMat:r3Ink,glow:r3Glow})||{}
  if(res.object&&res.object.isObject3D&&!res.object.parent)group.add(res.object)
  r3w.piece={group,res,err:0}
 }catch(err){console.error('r3w stage build '+stage,err);r3Dispose(group)}
}
function r3wFree(){
 if(r3w.piece){
  const pc=r3w.piece;r3w.piece=null
  try{if(pc.res.dispose)pc.res.dispose()}catch(err){console.error('r3w stage dispose',err)}
  r3Dispose(pc.group)
 }
 if(!r3w.group)return
 const g=r3w.group
 g.parent&&g.parent.remove(g)
 const seen=new Set()
 g.traverse(o=>{
  if(o.geometry&&!seen.has(o.geometry)){seen.add(o.geometry);o.geometry.dispose()}
  if(o.material&&!seen.has(o.material)){seen.add(o.material);if(o.material.map&&o.material.map!==r3GlowTex)o.material.map.dispose();if(o.material.emissiveMap)o.material.emissiveMap.dispose();o.material.dispose()}
  if(o.isInstancedMesh&&o.dispose&&o.instanceMatrix&&!seen.has(o.instanceMatrix)){seen.add(o.instanceMatrix)}
 })
 for(const t of [r3w.groundTex,r3w.groundEm])if(t)t.dispose()
 r3w.group=null;r3w.types=[];r3w.byName={};r3w.cache.clear();r3w.lights=[];r3w.glow=null;r3w.built=false
 r3w.groundTex=r3w.groundEm=null
}

r3Layer({name:'world',order:-10,
 init(scene){
  const pools=[];for(let i=0;i<r3wPoolN;i++)pools.push(new THREE.Vector4(0,0,1,0))
  r3w.uni={uTime:{value:0},uFocus:{value:new THREE.Vector4()},uFog:{value:new THREE.Vector2(800,3200)},uPool:{value:pools},uPoolCol:{value:new THREE.Color()}}
  r3wDummy.m=new THREE.Matrix4();r3wDummy.c=new THREE.Color();r3wDummy.v=new THREE.Vector3()
 },
 begin(stage){
  r3wFree()
  r3wBuild(stage)
  r3Scene.add(r3w.group)
 },
 frame(dt,t){
  if(!r3w.built)return
  const u=r3w.uni
  u.uTime.value=t
  const fx=p?p.x:r3Cam.x,fz=p?p.y:r3Cam.y
  u.uFocus.value.set(fx,fz,0,0)
  if(r3Scene.fog){u.uFog.value.set(r3Scene.fog.near,r3Scene.fog.far)}
  r3w.ground.position.set(Math.round(r3Cam.x),0,Math.round(r3Cam.y))
  // chunk window around the view (wider than the view; tall props below the bottom edge reach up into it)
  const dist=r3Cam.dist||1200,asp=(r3Camera&&r3Camera.aspect)||1.6,C=r3wChunk
  const hx=1.45*dist*Math.tan(r3Cam.fov*Math.PI/360)*asp+60
  // a tile's items reach from 400 left of its centre to 700 right (its island), and -300..+760 in z
  const i0=Math.ceil((r3Cam.x-hx-700)/C),i1=Math.floor((r3Cam.x+hx+400)/C)
  const j0=Math.ceil((r3Cam.y-.7*dist-200-760)/C),j1=Math.floor((r3Cam.y+.38*dist+300+300)/C)
  if(i0!==r3w.i0||i1!==r3w.i1||j0!==r3w.j0||j1!==r3w.j1){
   r3w.i0=i0;r3w.i1=i1;r3w.j0=j0;r3w.j1=j1
   r3wRebuild(i0,i1,j0,j1)
  }
  r3wLights(fx,fz,t)
  const pc=r3w.piece
  if(pc&&pc.res.update&&pc.err<3)try{pc.res.update(t,dt)}catch(err){if(!pc.err++)console.error('r3w stage update',err)}
 },
 end(){r3wFree()}
})
// Stage environment (runs before every other layer's begin): stages past the built-in three get an r3Stages entry
// (sky / fog / hemi / sun / sunDir / floor / lantern) from their art's `env` over the base stage's, colour-shifted,
// and the core lighting r3Begin already applied from the stage-0 fallback is re-applied from it.
const r3wEnv0=r3Stages.slice(0,3)
r3Layer({name:'stageenv',order:-2000,begin(stage){
 if(stage>=0&&stage<=2&&!r3wStageGet(stage,'env'))return
 const s=r3Stages[stage]=r3wStageLook(stage,'env',r3wEnv0)
 r3Scene.background=new THREE.Color(s.sky)
 if(r3Scene.fog)r3Scene.fog.color.set(s.fog);else r3Scene.fog=new THREE.Fog(s.fog,s.fogNear,s.fogFar)
 r3Hemi.color.set(s.hemiSky);r3Hemi.groundColor.set(s.hemiGround);r3Hemi.intensity=s.hemi
 r3Sun.color.set(s.sun);r3Sun.intensity=s.sunI
}})
// Points the few real lights at the lanterns nearest the player and feeds the nearest lanterns' warm ground pools
// to the floor shader; each fades out as it nears the cut-off rank, so nothing pops when the set changes.
function r3wLights(fx,fz,t){
 const L=r3w.lights,N=L.length,M=Math.max(N,r3wPoolN),lc=r3w.lc,n=r3w.lcN,bd=r3w.best,bi=r3w.bestI
 for(let k=0;k<=M;k++){bd[k]=1e12;bi[k]=-1}
 for(let i=0;i<n;i++){
  const dx=lc[i*4]-fx,dz=lc[i*4+2]-fz-60,d=dx*dx+dz*dz
  if(d>=bd[M])continue
  let k=M
  while(k>0&&bd[k-1]>d){bd[k]=bd[k-1];bi[k]=bi[k-1];k--}
  bd[k]=d;bi[k]=i
 }
 const cutL=Math.sqrt(bd[N]),cutP=Math.sqrt(bd[r3wPoolN])
 for(let k=0;k<N;k++){
  const l=L[k],i=bi[k]
  if(i<0){l.intensity=0;continue}
  l.position.set(lc[i*4],lc[i*4+1],lc[i*4+2])
  const d=Math.sqrt(bd[k]),fade=Math.max(0,Math.min(1,(cutL-d)/160,(1500-d)/300))
  const fl=.9+.1*Math.sin(t*8.1+i*1.7)*Math.sin(t*3.3+i)
  l.intensity=r3w.lightI*lc[i*4+3]*fade*fl
 }
 const pools=r3w.uni.uPool.value
 for(let k=0;k<r3wPoolN;k++){
  const v=pools[k],i=bi[k]
  if(i<0){v.w=0;continue}
  const d=Math.sqrt(bd[k]),fade=Math.max(0,Math.min(1,(cutP-d)/200))
  const fl=.93+.07*Math.sin(t*7.3+i*1.3)*Math.sin(t*2.9+i)
  v.set(lc[i*4],lc[i*4+2],175+15*lc[i*4+3],lc[i*4+3]*fade*fl)
 }
}
