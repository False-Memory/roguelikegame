// r3hero4.js — high-detail art for hero 4, Su Wanqing 苏晚晴 "Zither of the Pine Wind" (wave 7). Prefix r3h4.
// Registers r3Art.heroes[4]. Sheet: EXPANSION-HEROES.md §4.4. Built only from the wave-7 kit (r3Art.kit v2): sculpted
// head2 face, finger hands, crossed-collar inner robe + long pleated linen skirt, an open straight-collar woad coat
// (beizi, built here: lined, ivory-bordered, side slits, its back panel on an extra hinge bone 'coatB' so it streams
// when she runs/dashes), lined woad sleeves, a thin ivory cord sash with a jade bi on a linen tassel, a quilted qin
// strap, a low bun with a long wooden pin + pearl drop and a woad ribbon, loose side locks, and the guqin: slung
// diagonally across her back (head over the right shoulder) while she moves, floating level before her waist while she
// stands and plays (it swings round after ~0.35 s of stillness — the same beat as her "standing still plays faster").
// HERO CONTRACT (SPEC3D wave 6): r3Art.heroes[4](opts) -> THREE.Group ~70 tall, feet y=0, facing +Z; opts.lod
// 'hi'|'run'|'lo', opts.dark (rival: soot coat, ash border, oxblood ribbon, dull-red strings, red eye glint/rim).
// userData: pose/poseSelf(t,mode,dt) idle|stance|run|dash|attack|victory|defeat, update(dt,t), strike(dur),
// fx(flash,shimmer), fade(a), dispose(), makeGhost()/syncGhost(g), hand (right hand bone), qin (zither group), mode.
// Draw calls: 'run'/'lo' 6 (body + ink shell, head, qin, pendant, cloth strips) · 'hi' ~20 (merged per material).
// Zero allocation per frame in pose/update (scratch vectors below are reused).
const r3h4On=!!(window.THREE&&typeof r3Art==='object')
const r3h4Live=true   // registration gate (r3Art.heroes[4])
let r3h4HeadY=-1.8   // wave 8: head offset on the head bone (lower = shorter visible neck; was -1.05)
const r3h4Pal={
 skin:'#e6c7a6',lip:'#b8766a',blush:'#dcae98',iris:'#2b1d15',brow:'#4a382c',hair:'#15110f',
 coat:'#4f6f9f',border:'#ece4d2',inner:'#ece4d2',skirt:'#d8cfbd',lining:'#d8cfbd',strap:'#47638e',cord:'#ece4d2',
 jade:'#d9d6c4',tassel:'#d8cfbd',ribbon:'#4f6f9f',shoe:'#cdc2ab',pin:'#3a2a20',pearl:'#efe9dc',
 qin:'#2a1a14',qinD:'#1a100c',string:'#e4d8b0',hui:'#ece9df',peg:'#c8d2bf',qtassel:'#4f6f9f',
 ghost:'#9cc4ff',flash:'#ff5a4a',glow:'#cfe2ff',ink:'#2a2420',rim:null,eye:null,mark:'#9fcfb8',makeup:'plum'
}
const r3h4Dark={
 skin:'#b9a594',lip:'#7a4a46',blush:'#8a6a62',iris:'#5a1010',brow:'#0d0b0a',hair:'#0d0b0a',
 coat:'#141110',border:'#3a3533',inner:'#3a3533',skirt:'#3a3533',lining:'#2a2523',strap:'#1e1a19',cord:'#3a3533',
 jade:'#4a3e3b',tassel:'#3a3533',ribbon:'#6e1a1c',shoe:'#2a2523',pin:'#2a2624',pearl:'#5a4a48',
 qin:'#120c0a',qinD:'#0a0706',string:'#7a2422',hui:'#4a3e3b',peg:'#3a3533',qtassel:'#6e1a1c',
 ghost:'#ff4a3a',flash:'#ffffff',glow:'#ff8a80',ink:'#07080b',rim:'#8a1a1c',eye:'#ff3b30',mark:'#9a2024',makeup:'smoke'
}
const r3h4C=r3h4On?new THREE.Color():null,r3h4HSL={h:0,s:0,l:0}
function r3h4SS(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
function r3h4Gs(v,c,s){const d=v-c;return Math.exp(-d*d/(2*s*s))}
function r3h4Keys(K,t){if(t<=K[0][0])return K[0][1];for(let i=1;i<K.length;i++)if(t<=K[i][0]){const a=K[i-1],b=K[i],u=(t-a[0])/((b[0]-a[0])||1),s=u*u*(3-2*u);return a[1]+(b[1]-a[1])*s}return K[K.length-1][1]}
function r3h4Dye(hex,k){r3h4C.set(hex).getHSL(r3h4HSL);r3h4C.setHSL(r3h4HSL.h,r3h4HSL.s*(1-(k==null?.15:k)),r3h4HSL.l);return '#'+r3h4C.getHexString()}
// constant vertex colour (hex) on a geometry
function r3h4Col(g,hex){
 r3h4C.set(hex);const n=g.attributes.position.count,a=new Float32Array(n*3)
 for(let i=0;i<n;i++){a[i*3]=r3h4C.r;a[i*3+1]=r3h4C.g;a[i*3+2]=r3h4C.b}
 g.setAttribute('color',new THREE.BufferAttribute(a,3));return g
}
// reverse the winding (and normals) of an indexed geometry: an inward-facing lining
function r3h4Flip(g){
 const ix=g.index.array;for(let i=0;i<ix.length;i+=3){const t=ix[i+1];ix[i+1]=ix[i+2];ix[i+2]=t}
 g.index.needsUpdate=true;const n=g.attributes.normal;if(n){for(let i=0;i<n.array.length;i++)n.array[i]=-n.array[i];n.needsUpdate=true}
 return g
}
// ---------- the guqin (long axis +Y, head end +Y, strings face +Z, centred) ----------
// 49 long x 6.5 wide at the head / 4.5 at the tail x 2 thick, waisted outline with a neck and a waist notch, arched top.
function r3h4QinHW(y){ // half width at y (-24.5 tail .. 24.5 head)
 const t=(y+24.5)/49
 let w=2.25+.95*r3h4SS(.02,.66,t)
 w-=.36*r3h4Gs(t,.675,.013)+.3*r3h4Gs(t,.235,.022)
 const e=Math.max(0,Math.abs(y)-23.4)/1.1
 return w*(.6+.4*Math.sqrt(Math.max(0,1-e*e)))
}
function r3h4QinTop(xr){return .85+.45*(1-xr*xr)}
function r3h4Qin(K,lod,P){
 const hi=lod==='hi',lo=lod==='lo',n=hi?44:lo?12:24,cols=hi?28:lo?10:16,pts=[]
 for(let i=0;i<=n;i++)pts.push([0,-24.5+49*i/n,0])
 const body=K.loft(pts,(t,th)=>{
  const y=-24.5+49*t,hw=r3h4QinHW(y),c=Math.cos(th),s=Math.sin(th)
  const x=hw*Math.sign(c)*Math.pow(Math.abs(c),.32),xr=Math.min(1,Math.abs(x)/hw)
  const z=s>0?r3h4QinTop(xr)*Math.pow(s,.32):-.85*Math.pow(-s,.32)
  return [x,z]
 },{cols,capA:true,capB:true})
 const parts={body:[body],dark:[],hui:[],str:[],peg:[]}
 const yb=21.6,yt=-23.2,topC=r3h4QinTop(0)
 {const b=K.roundBox(5.4,.55,.55,.2,lo?1:2);b.translate(0,yb,topC+.2);parts.dark.push(b)}
 {const b=K.roundBox(3.9,.45,.42,.15,lo?1:2);b.translate(0,yt,topC+.15);parts.dark.push(b)}
 if(!lo){ // 13 mother-of-pearl hui along the player's edge (+X)
  const F=[1/8,1/6,1/5,1/4,1/3,2/5,1/2,3/5,2/3,3/4,4/5,5/6,7/8]
  for(const f of F){const y=yb-f*(yb-yt),hw=r3h4QinHW(y),x=hw-.6,d=new THREE.CylinderGeometry(.21,.21,.1,hi?10:6);d.rotateX(Math.PI/2)
   d.translate(x,y,r3h4QinTop(x/hw)+.03);parts.hui.push(d)}
 }
 if(hi){ // 7 strings (geometry on 'hi'), jade tuning pegs under the head
  for(let i=0;i<7;i++){const k=i/6-.5,a=new THREE.Vector3(k*4.0,yb,topC+.48),b=new THREE.Vector3(k*2.1,yt,topC+.36),len=a.distanceTo(b),r=.075-.004*i
   const c=new THREE.CylinderGeometry(r,r,len,4,1,true);const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),b.clone().sub(a).normalize())
   c.applyQuaternion(q);c.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);parts.str.push(c)}
 }
 if(!lo)for(let i=0;i<7;i++){const k=i/6-.5,p=new THREE.CylinderGeometry(.24,.16,1.5,hi?7:5);p.rotateX(Math.PI/2);p.translate(k*4.1,20.4,-.85-.75);parts.peg.push(p)}
 return parts
}
// ---------- the hero ----------
function r3h4Make(opts){
 opts=opts||{}
 const K=r3Art.kit,lod=opts.lod==='hi'||opts.lod==='lo'?opts.lod:'run',hi=lod==='hi',lo=lod==='lo',dark=!!opts.dark
 const P=dark?r3h4Dark:r3h4Pal
 const dye=h=>dark?h:r3h4Dye(h)
 const S=dark?K.set({lod,rim:P.rim,rimStrength:lo?.9:.8,rimPower:2.5}):K.set({lod,style:'wuxia'})
 const R=K.rig({height:70,heads:8,shoulders:.82,hips:.98})
 const H=R.H,J=R.j,root=R.root
 root.name='r3h4SuWanqing'
 const NJ=K.joints.length
 // shapes (no skinning yet): inner robe and the coat over it
 const ShI=K.robeShape(R,{shoulders:.82,waist:.88,flare:.95}),CL=.95
 const ShC=K.robeShape(R,{shoulders:.82,waist:.9,flare:1.05,layer:CL})
 const hipY=ShC.hips,slitY=hipY+.012*H,hemC=.035*H,topC=ShC.neck+.004*H
 // extra bone: hinge of the coat's back panel (must exist before the first R.skin call builds the skeleton)
 const coatB=new THREE.Bone();coatB.name='coatB';J.hips.add(coatB);R.bones.push(coatB);J.coatB=coatB
 coatB.position.set(0,slitY-K.restPos(R,'hips').y,-ShC.rz(slitY))
 const vcM=(preset,x)=>S.mat(preset,Object.assign({color:'#ffffff',vc:true,lod,repeat:2.5,normal:.6},x||{}))
 const M={
  skin:S.mat('skin',{color:P.skin,lod}),robe:vcM('linen'),coat:vcM('matte'),ivory:S.mat('matte',{color:P.border,lod}),
  inner2:S.mat('linen',{color:K.shade(P.inner,-.07),lod}),cord:S.mat('matte',{color:P.cord,lod}),hair:S.mat('hair',{color:P.hair,lod}),
  wood:S.mat('lacquer',{color:P.pin,satin:true,lod}),pearl:S.mat('jade',{color:P.pearl,lod}),shoe:S.mat('linen',{color:P.shoe,lod}),
  strap:S.mat('matte',{color:dye(P.strap),lod}),ribbon:S.mat('matte',{color:dye(P.ribbon),lod,side:'double'})
 }
 const parts=[]   // {m, col, mat}: merged at the end (per material on 'hi', all into one vertex-coloured mesh on run/lo)
 const add=(m,col,mat)=>{parts.push({m,col,mat:mat||m.material});return m}
 const bone=n=>J[n]

 // ===== body: neck, forearms (seen inside the cuffs), finger hands, cloud-toe shoes =====
 // wave 8: slim skinned kit neck on hi; run/lo merge the body into one cloth-textured mesh, so there the head carries a rigid skin neck
 if(hi||!K.neck)add(K.neck?K.neck(R,{sex:'f',r:1.3,material:M.skin,lod}):K.limb(R,{chain:['chest','neck','head'],r:[[0,3.0],[.45,2.2],[.7,2.05],[1,1.95]],sz:.95,post:1.0,material:M.skin,lod,bones:['chest','neck','head']}),P.skin)
 for(const s of ['L','R']){
  add(K.limb(R,{chain:['fore'+s,'hand'+s],r:[[0,1.55],[.7,1.22],[1,1.05]],post:.3,material:M.skin,lod}),P.skin)
  const hd=new THREE.Mesh(K.hand({side:s,pose:'relaxed',len:6.3,female:true,lod:hi?'run':'lo'}),M.skin);R.attach('hand'+s,hd);add(hd,P.skin)
  const sh=K.roundBox(2.9,2.1,7.0,.9,lo?1:hi?3:2);sh.translate(0,-2.1,1.7)
  const toe=new THREE.SphereGeometry(.85,lo?5:8,lo?4:6);toe.scale(1.05,.75,1.3);toe.translate(0,-1.35,5.05)
  add(R.attach('foot'+s,new THREE.Mesh(K.merge([sh,toe],{dispose:true}),M.shoe)),dye(P.shoe))
 }

 // ===== inner layer: ivory crossed-collar top over a floor-length pleated linen skirt =====
 const rb=K.robe(R,{material:M.robe,collar:M.ivory,collarW:.028,inner:M.inner2,hem:.01,folds:18,depth:.0045,shoulders:.82,waist:.88,flare:.95,repeatU:9,repeatV:9,lod})
 {const g=rb.body.geometry,p=g.attributes.position,n=p.count,a=new Float32Array(n*3),c1=new THREE.Color(P.inner),c2=new THREE.Color(P.skirt)
  for(let i=0;i<n;i++){const k=r3h4SS(ShI.tie-.8,ShI.tie+.6,p.getY(i));a[i*3]=c2.r+(c1.r-c2.r)*k;a[i*3+1]=c2.g+(c1.g-c2.g)*k;a[i*3+2]=c2.b+(c1.b-c2.b)*k}
  g.setAttribute('color',new THREE.BufferAttribute(a,3))}
 add(rb.body);if(rb.collar)add(rb.collar,P.border);if(rb.inner)add(rb.inner,K.shade(P.inner,-.07))

 // ===== outer coat (beizi): open front, straight ivory border up the front edges and round the neck, ivory hem, side
 // slits from the hip; lined with linen. Upper body + three lower panels; the back panel hangs on the coatB hinge. =====
 const cCoat=new THREE.Color(dye(P.coat)),cBord=new THREE.Color(P.border),cLin=new THREE.Color(P.lining)
 const gapK=[[hemC,.5],[ShC.knee,.45],[ShC.hips,.39],[ShC.tie,.39],[ShC.chest,.43],[ShC.neck-.03*H,.55],[topC,.72]]
 const gap=y=>r3h4Keys(gapK,y)
 const BW=1.0,TR=.14
 function panel(y0,y1,nr,a0,a1,nc,ed,lining){
  const rr=y=>(ShC.rx(y)+ShC.rz(y))*.5
  const cols=[],rows=[]
  if(ed.l)cols.push([0,0,1],[0,BW,1],[0,BW+TR,0]);else cols.push([0,0,0])
  for(let i=1;i<nc;i++)cols.push([2,i/nc,0])
  if(ed.r)cols.push([1,-(BW+TR),0],[1,-BW,1],[1,0,1]);else cols.push([1,0,0])
  if(ed.b)rows.push([y0,1],[y0+BW,1],[y0+BW+TR,0]);else rows.push([y0,0])
  for(let i=1;i<nr;i++)rows.push([y0+(y1-y0)*i/nr,0])
  if(ed.t)rows.push([y1-BW-TR,0],[y1-BW,1],[y1,1]);else rows.push([y1,0])
  const pos=[],uv=[],col=[],idx=[],NC=cols.length,off=lining?-.3:0
  for(let r=0;r<rows.length;r++){
   const y=rows[r][0],A0=a0(y),A1=a1(y),R0=rr(y),i0=ed.l?(BW+TR)/R0:0,i1=ed.r?(BW+TR)/R0:0
   for(let c=0;c<NC;c++){
    const C=cols[c],ang=C[0]===0?A0+C[1]/R0:C[0]===1?A1+C[1]/R0:A0+i0+(A1-i1-A0-i0)*C[1]
    const fold=y<ShC.hips?.24*Math.sin(ang*11)*r3h4SS(ShC.hips,ShC.hips-.1*H,y):0,k=off+fold-(ed.low?.22*r3h4SS(slitY-3,slitY,y):0)
    pos.push(Math.sin(ang)*(ShC.rx(y)+k),y,ShC.zc(y)+Math.cos(ang)*(ShC.rz(y)+k))
    uv.push(c/(NC-1)*9,(y-hemC)/(topC-hemC)*9)
    const cc=lining?cLin:(rows[r][1]||C[2])?cBord:cCoat;col.push(cc.r,cc.g,cc.b)
   }
  }
  for(let r=0;r<rows.length-1;r++)for(let c=0;c<NC-1;c++){const a=r*NC+c,b=a+1,d=a+NC,e=d+1;if(lining)idx.push(a,d,b,b,d,e);else idx.push(a,b,d,b,e,d)}
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals()
  return g
 }
 const both=(...a)=>hi?K.merge([panel(...a,false),panel(...a,true)],{dispose:true}):panel(...a,false)
 const ncU=hi?44:lo?14:24,nrU=hi?16:lo?5:9,nrL=hi?18:lo?6:10,ncS=hi?12:lo?4:6,ncB=hi?20:lo?7:11
 const PI=Math.PI,cst=()=>PI/2,cst2=()=>PI*1.5
 const legs=['hips','thighL','shinL','thighR','shinR']
 add(R.skin(both(slitY-1.4,topC,nrU,gap,y=>PI*2-gap(y),ncU,{l:1,r:1,t:1}),M.coat,{bones:['hips','spine','chest','neck'],power:3}))
 add(R.skin(both(hemC,slitY,nrL,gap,cst,ncS,{l:1,r:1,b:1,low:1}),M.coat,{bones:legs,power:3}))
 add(R.skin(both(hemC,slitY,nrL,cst2,y=>PI*2-gap(y),ncS,{l:1,r:1,b:1,low:1}),M.coat,{bones:legs,power:3}))
 {const bk=R.skin(both(hemC,slitY,nrL,cst,cst2,ncB,{l:1,r:1,b:1,low:1}),M.coat,{bones:legs,power:1.6});add(bk)
  // hinge weights: the back panel follows coatB more toward the hem
  const g=bk.geometry,p=g.attributes.position,SI=g.attributes.skinIndex.array,SW=g.attributes.skinWeight.array,bi=R.bones.indexOf(coatB)
  for(let i=0;i<p.count;i++){const w=.88*Math.pow(r3h4SS(slitY,hemC,p.getY(i)),.7);if(w<=0)continue
   let mi=0,mw=9;for(let k=0;k<4;k++)if(SW[i*4+k]<mw){mw=SW[i*4+k];mi=k}
   let tot=0;for(let k=0;k<4;k++)if(k!==mi)tot+=SW[i*4+k]
   for(let k=0;k<4;k++){if(k===mi){SI[i*4+k]=bi;SW[i*4+k]=w}else SW[i*4+k]=tot>0?SW[i*4+k]/tot*(1-w):0}}
  g.attributes.skinIndex.needsUpdate=g.attributes.skinWeight.needsUpdate=true}

 // ===== sleeves: moderately wide woad sleeves with an ivory cuff border, linen lining =====
 for(const s of ['L','R']){
  const o={side:s,material:M.coat,r0:.036,cuff:.057,drop:.056,post:.028,lod}
  const sl=K.sleeve(R,o),g=sl.geometry,uvA=g.attributes.uv,n=uvA.count,a=new Float32Array(n*3)
  for(let i=0;i<n;i++){const c=uvA.getY(i)>.955?cBord:cCoat;a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b}
  g.setAttribute('color',new THREE.BufferAttribute(a,3));add(sl)
  if(hi){const ln=K.sleeve(R,Object.assign({},o,{r0:.036*.92,cuff:.057*.94,drop:.056*.94,post:.027}));r3h4Flip(ln.geometry);r3h4Col(ln.geometry,P.lining);add(ln)}
 }

 // ===== thin ivory cord sash with a flat knot (tails and the pendant cord are verlet strips below) =====
 const ka=-.3,sw=.012,sy=K.restPos(R,'hips').y+.07*H
 const sa=K.sash(R,{material:M.cord,w:sw,thick:.3,knotAng:ka,tails:0,lod})
 add(sa.band,P.cord);if(sa.knot)add(sa.knot,P.cord)
 const kp=[Math.sin(ka)*(ShI.rx(sy)+.3),sy,ShI.zc(sy)+Math.cos(ka)*(ShI.rz(sy)+.3)]

 // ===== quilted woad qin strap across the chest (right shoulder -> left hip), over the coat =====
 {const path=[],nrm=[],N=hi?64:lo?20:36
  for(let i=0;i<=N;i++){const ang=-PI+i/N*PI*2,y=49.2-7.4*Math.sin(ang),rx=ShC.rx(y)+.45,rz=ShC.rz(y)+.45
   path.push([Math.sin(ang)*rx,y,ShC.zc(y)+Math.cos(ang)*rz]);const nx=Math.sin(ang)/rx,nz=Math.cos(ang)/rz,L=Math.hypot(nx,nz);nrm.push([nx/L,0,nz/L])}
  add(R.skin(K.band(path,nrm,2.1,.42),M.strap,{bones:['hips','spine','chest','neck'],power:3}),dye(P.strap))}

 // ===== head: long serene oval, lowered gaze; low loose bun with a long wooden pin + pearl drop, woad ribbon =====
 // wave 8: her own expression entry (serene but awake: the kit 'serene' lowers the lids to .7, which reads as asleep)
 if(K.expressions&&!K.expressions.r3h4Still)K.expressions.r3h4Still={browIn:.03,browUp:.012,eye:.88,smile:.055,mw:.96,asym:0,open:0}
 const HK=K.headKit({set:S,lod,sex:'f',age:.38,build:.4,skin:P.skin,iris:P.iris,brow:P.brow,lip:P.lip,blush:P.blush,
  eyes:hi?'mesh':'paint',eyeGlow:dark?P.eye:undefined,h:8.55,w:6.3,jaw:.64,chin:.78,open:.78,tilt:.12,eyeR:.063,hollow:.1,cheek:1.05,browThick:.55,seed:4,
  // wave 8 face (W8/FACES.md): serene lowered phoenix eyes, willow brows, plum tint, a pale jade dot; curtain fringe
  eye:'phoenix',browStyle:'willow',expr:K.expressions&&K.expressions.r3h4Still?'r3h4Still':'serene',makeup:P.makeup,mark:P.mark,markStyle:'dot',hair:P.hair,hairline:'round',fringe:'curtain',sideburns:.5,
  neck:!hi&&K.neck?{r:1.3,len:4.4}:undefined})
 const hg=HK.group;hg.position.set(0,r3h4HeadY,.3);J.head.add(hg)
 const U=HK.geo.userData,HP=U.P,sp=[0,0,0],sn=[0,0,0],Y=new THREE.Vector3(0,1,0)
 // wave 8: hair cap follows the painted hairline; curtain fringe + long side locks merged into it (no extra draw call)
 {const cg=K.fringe?K.merge([K.hairCap(HK.geo,{lod,repeat:5,depth:.08}),K.fringe(HK.geo,{style:'curtain',lod,seed:4,len:1.15,w:.9})].concat(lo?[]:[K.sideLocks(HK.geo,{lod,len:4.6,w:1.2,n:hi?2:1,curl:.12,drift:[0,.16]})]),{dispose:true})
   :K.hairCap(HK.geo,{lod,repeat:5,depth:.08,line:a=>{const q=Math.abs(a);return .785+.03*r3h4Gs(a,0,.07)-.06*r3h4SS(0,.8,q)-.2*r3h4SS(.75,1.45,q)+.05*r3h4Gs(q,1.62,.1)-.1*r3h4SS(1.75,2.6,q)}})
  const cap=new THREE.Mesh(cg,M.hair);hg.add(cap);add(cap,P.hair)}
 U.surf(PI,.3,sp,sn)
 const bunN=new THREE.Vector3(sn[0],sn[1]-.35,sn[2]).normalize(),bunQ=new THREE.Quaternion().setFromUnitVectors(Y,bunN)
 const bunP=new THREE.Vector3(sp[0],sp[1],sp[2]).addScaledVector(bunN,-.55)
 {const b=new THREE.Mesh(K.topknot({style:'bun',r:2.25,h:2.8,grooves:7,twist:1.4,segs:lo?10:hi?24:16}),M.hair);b.position.copy(bunP);b.quaternion.copy(bunQ);b.scale.set(1.18,1,1);hg.add(b);add(b,P.hair)}
 {const t=new THREE.TorusGeometry(2.2,.32,lo?4:6,lo?10:22);t.rotateX(PI/2);t.translate(0,.75,0);const m=new THREE.Mesh(t,M.ribbon);m.position.copy(bunP);m.quaternion.copy(bunQ);m.scale.set(1.18,1,1);hg.add(m);add(m,dye(P.ribbon))}
 const bunC=bunP.clone().addScaledVector(bunN,1.5)
 {const pin=new THREE.Mesh(K.hairpin({len:11,r:.17,head:'plain',segs:lo?5:8}),M.wood);pin.position.copy(bunC);pin.rotation.set(.12,-.18,-.32);hg.add(pin);add(pin,P.pin)
  if(!lo){const ch=new THREE.CylinderGeometry(.04,.04,1.1,3);ch.translate(0,-.55,0);const pr=new THREE.SphereGeometry(.34,hi?10:6,hi?8:5);pr.translate(0,-1.35,0)
   const dg=new THREE.Mesh(K.merge([ch,pr],{dispose:true}),M.pearl);dg.position.set(-5.6,-.1,0);pin.add(dg);add(dg,P.pearl)}}

 // ===== the guqin =====
 const qinG=new THREE.Group();qinG.name='r3h4Qin';root.add(qinG)
 const QP=r3h4Qin(K,lod,P),qinMeshes=[]
 if(hi){
  const qm=S.mat('lacquer',{color:P.qin,satin:true,lod}),qd=S.mat('lacquer',{color:P.qinD,satin:true,lod})
  const mk=(list,mat)=>{if(!list.length)return;const m=new THREE.Mesh(K.merge(list,{dispose:true}),mat);m.castShadow=true;qinG.add(m);qinMeshes.push(m)}
  mk(QP.body,qm);mk(QP.dark,qd);mk(QP.hui,S.mat('silk',{color:P.hui,lod}));mk(QP.str,S.mat('matte',{color:P.string,lod}));mk(QP.peg,S.mat('jade',{color:P.peg,lod}))
 }else{
  const list=[];for(const g of QP.body)list.push(r3h4Col(g,P.qin));for(const g of QP.dark)list.push(r3h4Col(g,P.qinD))
  for(const g of QP.hui)list.push(r3h4Col(g,P.hui));for(const g of QP.peg)list.push(r3h4Col(g,P.peg))
  const m=new THREE.Mesh(K.merge(list,{dispose:true}),vcM('lacquer',{satin:true,tex:false}));m.castShadow=true;qinG.add(m);qinMeshes.push(m)
 }
 // the string that snaps on defeat (a curled line off the head end), hidden otherwise
 const snapStr=(()=>{const pts=[];for(let i=0;i<=14;i++){const u=i/14,a=u*PI*3.2,r=.4+2.6*u;pts.push([-2.0-r*(1-Math.cos(a))*.5,21.6+Math.sin(a)*r*.6-u*2.5,1.85+.6*u])}
  const m=new THREE.Mesh(K.tube(pts,.07,{sides:4,segs:28,caps:false}),S.mat('matte',{color:P.string,lod}));m.visible=false;m.userData.noInk=true;qinG.add(m);return m})()

 // ===== verlet strips: bun ribbon ends, loose side locks, cord tails + jade bi pendant, qin tassels =====
 const dyn=[],dynHair=[]
 const hgOff=hg.position
 const headLocal=(x,y,z)=>[x+hgOff.x,y+hgOff.y,z+hgOff.z]
 const chestCol=[{obj:J.chest,a:[0,2.5,.3],r:6.3}],backCol=[{obj:J.chest,a:[0,1.5,-.8],r:7.6},{obj:J.hips,a:[0,1,-.5],r:7.2}]
 const hipsLocal=v=>K.rest(R,()=>{const w=new THREE.Vector3(v[0],v[1],v[2]);J.hips.worldToLocal(w);return [w.x,w.y,w.z]})
 const strip=(o,col,hair)=>{const C=R.cloth(Object.assign({material:false,side:[1,0,0]},o));(hair&&hi?dynHair:dyn).push({C,col});return C}
 const rRows=hi?10:lo?4:7
 for(const s of [1,-1]){
  const b=bunC.clone().addScaledVector(bunN,-.6);strip({anchor:'head',rows:rRows,len:s>0?16:14.5,width:.8,taper:.75,pins:[headLocal(b.x+s*.7,b.y-1.4,b.z-.2)],dir:[s*.08,-1,-.25],colliders:backCol,damp:.95},K.shade(dye(P.ribbon),-.12))
  const locks=K.sideLocks?0:hi?2:1   // wave 8: the stiff dynamic locks are replaced by the kit side locks in the hair mesh
  for(let k=0;k<locks;k++){U.surf(s*(1.42+.1*k),.6-.04*k,sp,sn)
   strip({anchor:'head',rows:hi?10:lo?4:6,len:13-2*k,width:k?.5:.8,taper:k?.3:.35,pins:[headLocal(sp[0]+sn[0]*.35,sp[1],sp[2]+sn[2]*.35+.2*k)],dir:[s*.12,-1,.18],colliders:chestCol,damp:.93,gravity:500,side:[s*.75,0,.65]},P.hair,true)}
 }
 const kpL=hipsLocal([kp[0]+.4,kp[1]-.5,kp[2]+.35]),kpR=hipsLocal([kp[0]-.4,kp[1]-.5,kp[2]+.35])
 const legCol=R.colliders.slice(0,4)
 strip({anchor:'hips',rows:lo?3:6,len:13,width:.42,taper:.8,pins:[kpL],colliders:legCol},P.cord)
 strip({anchor:'hips',rows:lo?3:5,len:10.5,width:.42,taper:.8,pins:[kpR],colliders:legCol},P.cord)
 // jade bi on a linen tassel, hanging from the knot on a short cord
 const pendG=new THREE.Group();pendG.name='r3h4Pendant'
 {const disc=K.jadeDisc(1.35,.45,.3,lo?10:hi?24:16),tas=K.tassel(5.2,.42,lo?5:hi?12:8);tas.translate(0,-2.75,0)
  const knot=new THREE.SphereGeometry(.3,6,5);knot.translate(0,-2.85,0)
  if(hi){pendG.add(new THREE.Mesh(disc,S.mat('jade',{color:P.jade,lod})));pendG.add(new THREE.Mesh(K.merge([tas,knot],{dispose:true}),S.mat('matte',{color:P.tassel,lod,side:'double'})))}
  else pendG.add(new THREE.Mesh(K.merge([r3h4Col(disc,P.jade),r3h4Col(tas,P.tassel),r3h4Col(knot,P.tassel)],{dispose:true}),vcM('jade',{side:'double'})))}
 const pend=K.pendant(R,{anchor:'hips',at:hipsLocal([kp[0]+.1,kp[1]-.6,kp[2]+.45]),len:.085,cordW:.3,cordMat:false,obj:pendG,rows:lo?3:5})
 dyn.push({C:pend.cord,col:P.cord})
 if(!lo)for(const s of [1,-1])strip({anchor:qinG,rows:hi?5:3,len:5.5,width:.5,taper:.6,pins:[[s*1.3,21.2,-1.7]],colliders:[]},dye(P.qtassel))

 // ===== merge the static/skinned parts =====
 const I4=new THREE.Matrix4()
 K.rest(R,()=>{
  for(const p of parts){const m=p.m
   if(!m.isSkinnedMesh){let a=m.parent;while(a&&!a.isBone)a=a.parent
    const g=m.geometry,n=g.attributes.position.count,si=new Float32Array(n*4),sw=new Float32Array(n*4),bi=Math.max(0,R.bones.indexOf(a))
    for(let i=0;i<n;i++){si[i*4]=bi;sw[i*4]=1}
    g.setAttribute('skinIndex',new THREE.BufferAttribute(si,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(sw,4))
    p.mx=m.matrixWorld.clone()}
   if(!hi&&!m.geometry.attributes.color)r3h4Col(m.geometry,p.col||'#ffffff')
  }
 })
 const groups=new Map(),bodyMat=hi?null:vcM('matte',{side:'double'})
 for(const p of parts){const k=hi?p.mat:bodyMat;let L=groups.get(k);if(!L){L=[];groups.set(k,L)}L.push(p)}
 const bodies=[]
 for(const [mat,L] of groups){
  const g=K.merge(L.map(p=>p.mx?[p.m.geometry,p.mx]:p.m.geometry),{dispose:true})
  for(const p of L)p.m.parent&&p.m.parent.remove(p.m)
  const sm=new THREE.SkinnedMesh(g,mat);root.add(sm);sm.bind(R.skeleton,I4);sm.frustumCulled=false;sm.castShadow=true;bodies.push(sm)
 }
 parts.length=0
 // ink: a thin warm shell on the body silhouette only (run/lo), none on 'hi'
 if(!hi){root.traverse(o=>{if(o.isMesh&&bodies.indexOf(o)<0)o.userData.noInk=true});K.outline(root,S,P.ink,lo?.45:.35)}

 // ===== dynamic strips -> one mesh each (root space) =====
 function dynMesh(list,mat){
  if(!list.length)return null
  let nv=0;for(const e of list){e.v0=nv;nv+=(e.C.rows+1)*2}
  const Pp=new Float32Array(nv*3),Nn=new Float32Array(nv*3),Uv=new Float32Array(nv*2),Co=new Float32Array(nv*3),idx=[]
  for(const e of list){const rows=e.C.rows;r3h4C.set(e.col)
   for(let r=0;r<=rows;r++){const v=e.v0+r*2;Uv[v*2]=0;Uv[v*2+1]=1-r/rows;Uv[v*2+2]=1;Uv[v*2+3]=1-r/rows
    for(let k=0;k<2;k++){Co[(v+k)*3]=r3h4C.r;Co[(v+k)*3+1]=r3h4C.g;Co[(v+k)*3+2]=r3h4C.b}
    if(r<rows)idx.push(v,v+2,v+1,v+1,v+2,v+3)}}
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.BufferAttribute(Pp,3).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('normal',new THREE.BufferAttribute(Nn,3).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('uv',new THREE.BufferAttribute(Uv,2));g.setAttribute('color',new THREE.BufferAttribute(Co,3));g.setIndex(idx)
  const m=new THREE.Mesh(g,mat);m.frustumCulled=false;m.userData.r3rCloth=true;m.userData.noInk=true;root.add(m)
  return {m,g,list,Pp,Nn}
 }
 const D1=dynMesh(dyn,vcM('matte',{side:'double'})),D2=dynMesh(dynHair,S.mat('hair',{color:P.hair,lod,side:'double',cards:true}))
 const W={s:new THREE.Vector3(),d:new THREE.Vector3(),c:new THREE.Vector3(),n:new THREE.Vector3(),a:new THREE.Vector3(),inv:new THREE.Matrix4()}
 function dynWrite(D){
  if(!D)return
  const inv=W.inv,A=D.Pp,Nn=D.Nn
  for(let q=0;q<D.list.length;q++){const e=D.list[q],C=e.C,Pc=C.pos,rows=C.rows
   W.s.copy(C.side).transformDirection(C.anchor.matrixWorld)
   for(let r=0;r<=rows;r++){
    const i3=r*3,j=r<rows?r+1:r,k=r<rows?r:r-1
    W.d.set(Pc[j*3]-Pc[k*3],Pc[j*3+1]-Pc[k*3+1],Pc[j*3+2]-Pc[k*3+2]).normalize()
    W.c.copy(W.s).addScaledVector(W.d,-W.s.dot(W.d));if(W.c.lengthSq()<1e-8)W.c.set(1,0,0);W.c.normalize()
    const w=C.width*.5*(1-(1-C.taper)*r/rows)
    W.n.crossVectors(W.d,W.c).normalize().transformDirection(inv)
    const o=(e.v0+r*2)*3
    W.a.set(Pc[i3]-W.c.x*w,Pc[i3+1]-W.c.y*w,Pc[i3+2]-W.c.z*w).applyMatrix4(inv);A[o]=W.a.x;A[o+1]=W.a.y;A[o+2]=W.a.z
    W.a.set(Pc[i3]+W.c.x*w,Pc[i3+1]+W.c.y*w,Pc[i3+2]+W.c.z*w).applyMatrix4(inv);A[o+3]=W.a.x;A[o+4]=W.a.y;A[o+5]=W.a.z
    Nn[o]=Nn[o+3]=W.n.x;Nn[o+1]=Nn[o+4]=W.n.y;Nn[o+2]=Nn[o+5]=W.n.z
   }
  }
  D.g.attributes.position.needsUpdate=true;D.g.attributes.normal.needsUpdate=true
 }

 // ================= ANIMATION =================
 const T=new Float32Array(NJ*3),Cc=new Float32Array(NJ*3),JI={}
 K.joints.forEach((n,i)=>{JI[n]=i*3})
 const s3=(n,x,y,z)=>{const i=JI[n];T[i]=x;T[i+1]=y;T[i+2]=z}
 const a3=(n,x,y,z,k)=>{const i=JI[n];T[i]+=x*k;T[i+1]+=y*k;T[i+2]+=z*k}
 const l3=(n,x,y,z,k)=>{const i=JI[n];T[i]+=(x-T[i])*k;T[i+1]+=(y-T[i+1])*k;T[i+2]+=(z-T[i+2])*k}
 const A={mode:'',t0:0,posed:false,strT:0,strD:.3,hurt:0,lastF:0,still:0,qkT:0,qk:0,qdT:0,qd:0,coatT:0,coat:0,hx:0,hy:0,hz:0,tx:0,ty:0,tz:0}
 const hipRest=R.restPos[0].clone(),TAU=PI*2
 // playing pose (hands resting on the floating qin) and the hands-at-rest pose, blended by the qin's arrival
 function arms(pl,t){
  const pr=Math.pow(Math.max(0,Math.sin(t*TAU*.7)),6),sl=Math.sin(t*TAU*.27)
  s3('armR',.05-.05*pl,-.1*pl,-.1-.03*pl);s3('foreR',-.28-1.22*pl-.05*pr*pl,0,0);s3('handR',(.32+.16*pr)*pl,.15+1.3*pl,0)
  s3('armL',.05-.05*pl,(-.36+.05*sl)*pl,.1-.07*pl);s3('foreL',-.28-1.22*pl,0,0);s3('handL',(.32+.06*sl)*pl,-.15-1.3*pl,0)
 }
 function base(mode,t,mt){
  const br=Math.sin(t*TAU*.25)
  A.tx=A.ty=A.tz=0;A.coatT=0;A.qdT=0
  if(mode==='run'){
   const ph=t*2.8*TAU,s=Math.sin(ph),c=Math.cos(ph)
   s3('thighL',-.6*s-.12,0,.03);s3('thighR',.6*s-.12,0,-.03)
   s3('shinL',.18+.95*Math.max(0,c),0,0);s3('shinR',.18+.95*Math.max(0,-c),0,0)
   s3('footL',-.2*s,0,0);s3('footR',.2*s,0,0)
   A.ty=-1.3+1.5*Math.abs(s)
   s3('hips',0,.1*s,0);s3('spine',.17,0,0);s3('chest',.03,-.1*s,0);s3('neck',-.06,.04*s,0);s3('head',-.07,0,0)
   // qinggong carriage: arms trailing low and a little out, sleeves streaming
   s3('armL',.5+.1*s,0,.3);s3('foreL',-.3,0,0);s3('handL',.15,-.2,.08)
   s3('armR',.5-.1*s,0,-.3);s3('foreR',-.3,0,0);s3('handR',.15,.2,-.08)
   A.coatT=.38+.12*Math.sin(ph*2)
  }else if(mode==='dash'){
   // a long weightless gliding step: lead leg reaching, arms swept back like wings, the coat streaming flat
   s3('spine',.4,0,0);s3('chest',.08,0,0);s3('neck',-.22,0,0);s3('head',-.18,0,0)
   s3('thighL',-1.0,0,.05);s3('shinL',.3,0,0);s3('footL',.25,0,0);s3('thighR',.72,0,-.05);s3('shinR',.85,0,0);s3('footR',.45,0,0)
   A.ty=-3.5;A.tz=1.5
   s3('armL',1.05,0,.5);s3('foreL',-.12,0,0);s3('handL',.25,-.2,0);s3('armR',1.05,0,-.5);s3('foreR',-.12,0,0);s3('handR',.25,.2,0)
   A.coatT=1.25
  }else if(mode==='victory'){
   // lays her right palm flat on the strings to silence them, then inclines her head
   const lay=r3h4SS(.1,.55,mt),bow=r3h4SS(.55,1.4,mt)
   arms(1,t);s3('armR',0,.38,-.04);s3('foreR',-1.48,0,0);s3('handR',.1+.45*(1-lay),1.5,0)
   s3('spine',.05+.08*bow,0,0);s3('chest',.02*br,0,0);s3('neck',.05+.12*bow,0,0);s3('head',.12+.3*bow,0,0)
   s3('thighL',-.03,0,.05);s3('thighR',.02,0,-.05)
  }else if(mode==='defeat'){
   // kneels, the qin laid across her knees, head bowed (one string has snapped)
   const k=r3h4SS(0,.9,mt)
   s3('thighL',-1.2*k,0,.1);s3('shinL',2.65*k,0,0);s3('footL',1.3*k,0,0)
   s3('thighR',-1.2*k,0,-.1);s3('shinR',2.65*k,0,0);s3('footR',1.3*k,0,0)
   A.ty=-28*k;A.tz=-2.5*k;A.qdT=k
   s3('spine',.2,0,0);s3('chest',.08,0,0);s3('neck',.2,0,0);s3('head',.42,.08,0)
   s3('armR',-.18,-.05,-.12);s3('foreR',-.95,0,0);s3('handR',.35,1.45,0)
   s3('armL',-.18,-.3,.12);s3('foreL',-.95,0,0);s3('handL',.35,-1.45,0)
   A.coatT=1.35*k
  }else{
   // idle / stance / attack: stillness; the qin floats level before her, hands resting on it, eyes on the strings
   const pl=A.qk,w=Math.sin(t*TAU/7)
   s3('hips',0,.02*w,.018*w);A.tx=.25*w;A.ty=-.15+.12*br
   s3('spine',.03*pl,0,-.012*w);s3('chest',.015*br,0,.01*w);s3('neck',.04*pl,0,0)
   s3('head',(mode==='stance'?.1:.22)*pl+.015*br,.06*Math.sin(t*.31),-.015*w)
   s3('thighL',-.04,0,.05);s3('thighR',.02,0,-.05);s3('shinL',.06,0,0);s3('footL',-.02,0,0)
   arms(pl,t)
   A.coatT=.04*Math.sin(t*1.1)
  }
 }
 // one note: sweep across the strings (qin before her) or an open-palm sweep that throws the note (on the move)
 function strike(ph,a,moving){
  const wind=r3h4SS(0,.16,ph)*(1-r3h4SS(.16,.3,ph)),hit=r3h4SS(.14,.34,ph)*(1-r3h4SS(.6,1,ph))
  if(!moving&&A.qk>.5){
   l3('armR',-.25*wind-.5*hit,-.1-.1*hit,-.13-.85*hit,a);l3('foreR',-1.5+.2*wind+.85*hit,0,0,a);l3('handR',.32-.25*wind-.5*hit,1.45-.6*hit,0,a)
   a3('chest',0,.05*wind-.16*hit,0,a);a3('head',-.1*hit,-.12*hit,0,a);a3('handL',.12*hit,0,0,a)
  }else{
   l3('armR',-.4*wind-1.25*hit,0,-.2-.55*hit,a);l3('foreR',-.6*wind-.15*hit,0,0,a);l3('handR',-.1,1.2*hit,0,a)
   a3('chest',0,.12*wind-.22*hit,0,a)
  }
 }
 const mI=new THREE.Matrix4(),mA=new THREE.Matrix4(),vB=new THREE.Vector3(),vF=new THREE.Vector3(),vS=new THREE.Vector3(),qB=new THREE.Quaternion()
 const qBack=new THREE.Matrix4().compose(new THREE.Vector3(0,-4.3,-(ShC.rz(47)+1.75)),new THREE.Quaternion().setFromEuler(new THREE.Euler(0,PI,.5,'ZYX')),new THREE.Vector3(1,1,1))
 const qFront=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0,0,-1),new THREE.Vector3(-1,0,0),new THREE.Vector3(0,1,0)))
 const vDef=new THREE.Vector3(0,11.8,9.6)
 function pose(t,mode,dt){
  mode=mode||'idle';t=+t||0;dt=dt>0?Math.min(dt,.1):0
  if(mode!==A.mode){A.mode=mode;A.t0=t}
  let mt=t-A.t0;if(mt<0){A.t0=t;mt=0}
  const moving=mode==='run'||mode==='dash'
  A.still=moving?0:A.still+dt
  if(!A.posed&&!moving)A.still=.35
  A.qkT=mode==='stance'||mode==='victory'||mode==='defeat'||(!moving&&A.still>=.35)?1:0
  if(!A.posed){A.qk=A.qkT}
  T.fill(0)
  base(mode,t,mt)
  let a=0,ph=0
  if(A.strT>0){ph=1-A.strT/A.strD;a=Math.min(1,ph/.06,(1-ph)/.3);A.strT-=dt}
  else if(mode==='attack'){ph=(mt*1.6)%1;a=1}
  if(a>0)strike(ph,a,moving)
  const rate=mode==='defeat'?2.6:mode==='victory'?5:a>0?30:mode==='dash'?18:mode==='run'?12:8
  const k=!A.posed?1:dt>0?1-Math.exp(-dt*rate):0,kq=!A.posed?1:dt>0?1-Math.exp(-dt*(A.qkT>A.qk?5:9)):0
  for(let i=0;i<T.length;i++)Cc[i]+=(T[i]-Cc[i])*k
  A.hx+=(A.tx-A.hx)*k;A.hy+=(A.ty-A.hy)*k;A.hz+=(A.tz-A.hz)*k
  A.coat+=(A.coatT-A.coat)*(!A.posed?1:dt>0?1-Math.exp(-dt*(mode==='dash'?14:6)):0)
  A.qk+=(A.qkT-A.qk)*kq;A.qd+=(A.qdT-A.qd)*k
  A.posed=true
  const B=R.bones
  for(let i=0;i<NJ;i++)B[i].rotation.set(Cc[i*3],Cc[i*3+1],Cc[i*3+2])
  J.hips.position.set(hipRest.x+A.hx,hipRest.y+A.hy,hipRest.z+A.hz)
  coatB.rotation.x=A.coat
  // hurt flinch (rising edge of the hurt flash)
  if(A.hurt>0){const h=Math.sin(Math.min(1,A.hurt/.3)*PI);J.spine.rotation.x-=.14*h;J.chest.rotation.x-=.16*h;J.head.rotation.x-=.2*h
   J.armL.rotation.z+=.22*h;J.armR.rotation.z-=.22*h;A.hurt-=dt}
  // qin: slung on the back (chest space) <-> floating before her (root space), swung round over the shoulder
  J.chest.updateWorldMatrix(true,false)
  mI.copy(root.matrixWorld).invert()
  mA.multiplyMatrices(mI,J.chest.matrixWorld).multiply(qBack);mA.decompose(vB,qB,vS)
  vF.set(0,38.2+.3*Math.sin(t*TAU*.25),13.9).lerp(vDef,A.qd)
  const q=A.qk
  qinG.position.lerpVectors(vB,vF,q);qinG.position.y+=5*Math.sin(PI*q);qinG.position.z+=3*Math.sin(PI*q)
  qinG.quaternion.slerpQuaternions(qB,qFront,q)
  if(A.qd>.01)qinG.rotateOnAxis(Y,.12*A.qd)
  snapStr.visible=A.qd>.5
  R.update(dt)
  W.inv.copy(root.matrixWorld).invert()
  dynWrite(D1);dynWrite(D2)
 }

 // ================= CONTRACT =================
 const ud=root.userData
 ud.mode=opts.game||dark?'idle':'stance'
 ud.hand=J.handR;ud.qin=qinG
 ud.pose=(t,mode,dt)=>pose(t,mode,dt)
 ud.poseSelf=ud.pose
 ud.update=(dt,t)=>pose(t,ud.mode||'idle',dt)
 ud.strike=dur=>{A.strD=Math.max(.16,dur||.3);A.strT=A.strD}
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
 pose(0,ud.mode,0)
 return root
}
if(r3h4On&&r3h4Live&&r3Art.kit&&r3Art.kit.version>=2)r3Art.heroes[4]=r3h4Make
