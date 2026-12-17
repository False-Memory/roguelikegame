// r3hero6.js — Mistbound 3D, hero 6 YAN ZHAOXUE "the Nine-Ring Escort" (Nine-Ring Broadsword). Prefix r3h6.
// HERO CONTRACT (SPEC3D wave 6/7): r3Art.heroes[6](opts) -> THREE.Group ~70 tall (bun above), feet y=0, facing +Z.
// opts.dark = rival (soot robe, black vest, oxblood sash, tarnished rings, red eye glint); opts.lod 'hi'|'run'|'lo'.
// Sheet: EXPANSION-HEROES.md §4.6 — tea-brown knee-length round-collar riding robe with side slits over charcoal trousers
// and knee boots, riveted leather vest + one leather pauldron (left), willow-green sash knotted at the left hip (the one
// accent), belt with an escort-agency tally and a flask, dark wool half-cloak pinned at the left shoulder (verlet), high
// bun with a leather thong + bronze pin and one braid (verlet), sculpted calm face (square jaw, wind-reddened cheeks,
// pale scar), finger hands; a broad nine-ring dao (rings hang by gravity, rattle on strikes and light up with the
// art's ring count artRun.ws.ringdao.rings in-run).
// Built only from r3Art.kit (wave 7 API) + core THREE. Every body part (soft robe/limbs and rigid pieces alike) is
// skinned to ONE skeleton = the kit rig's 19 bones + extra bones (weapon, 9 rings, 9 ring glows, 2 left-hand shapes),
// then merged per material ('hi') or into one vertex-coloured cloth mesh + one metal mesh ('run'/'lo') -> run is
// ~7 draw calls. Pose: kit R.animate for the legs/spine + own smoothed targets for arms, torso, weapon (child of the
// root, follows the right fist or is planted for the victory salute); zero allocation per frame.
const r3h6Enabled=true
const r3h6Ok=!!(window.THREE&&typeof r3Art==='object'&&r3Art)

const r3h6Pal={
 hero:{skin:'#c9966e',hair:'#15110f',inner:'#ece4d2',robe:'#5a4636',vest:'#3a2a20',rivet:'#b0894a',sash:'#5d7a2a',
  belt:'#2a1f18',cloak:'#2e241d',trou:'#3e3c41',boot:'#1b1714',bootCuff:'#3a2c22',bracer:'#3a2a20',steel:'#c9ced0',
  spine:'#7a7f83',iron:'#3a3838',grip:'#2a2018',bronze:'#9a7038',flask:'#5e4a34',thong:'#4a3426',lip:'#a8625a',
  iris:'#2b1d15',brow:'#1a1410',blush:'#c0645a',scar:'#e6c6ae',ringGlow:'#ffb45a',rim:null,flash:'#ff5a4a',ghost:'#c3e070'},
 dark:{skin:'#a07c66',hair:'#0b0909',inner:'#3a3533',robe:'#141110',vest:'#0c0a0a',rivet:'#4a3a26',sash:'#6e1a1c',
  belt:'#120e0c',cloak:'#0a0909',trou:'#161415',boot:'#0b0909',bootCuff:'#161210',bracer:'#120e0c',steel:'#4a4644',
  spine:'#2a2624',iron:'#2a2624',grip:'#120e0c',bronze:'#4a3a26',flask:'#1e1612',thong:'#1e1410',lip:'#6a3a38',
  iris:'#5a1010',brow:'#0a0808',blush:'#7a3a36',scar:'#9a8a80',ringGlow:'#ff3b30',rim:'#8a1e22',flash:'#ffffff',ghost:'#ff5a4a'}
}
// layout of the smoothed pose targets (see r3h6Target)
const r3h6AJ=['clavL','armL','foreL','handL','clavR','armR','foreR','handR']
const r3h6N=50,r3h6WP=24,r3h6CH=27,r3h6SP=30,r3h6HP=33,r3h6HD=36,r3h6PL=39,r3h6PM=40,r3h6TL=41,r3h6TR=44,r3h6NK=47

// ---------- geometry helpers ----------
// Loft of a closed polygon section along +Z: sec(i, t, out[]) writes nS [x,y] pairs for station i (t 0..1).
function r3h6Loft(ns,nS,zf,sec){
 const pos=[],idx=[],s=new Float32Array(nS*2)
 for(let i=0;i<ns;i++){const t=i/(ns-1);sec(i,t,s);for(let k=0;k<nS;k++)pos.push(s[k*2],s[k*2+1],zf(t))}
 for(let i=0;i<ns-1;i++)for(let k=0;k<nS;k++){const a=i*nS+k,b=i*nS+(k+1)%nS,c=a+nS,d=b+nS;idx.push(a,b,c,b,d,c)}
 // end caps (fan)
 for(let k=1;k<nS-1;k++){idx.push(0,k+1,k);const o=(ns-1)*nS;idx.push(o,o+k,o+k+1)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx)
 const n=g.toNonIndexed();g.dispose();n.computeVertexNormals()
 const uv=new Float32Array(n.attributes.position.count*2),P=n.attributes.position
 for(let i=0;i<P.count;i++){uv[i*2]=P.getZ(i)*.05;uv[i*2+1]=P.getY(i)*.2}
 n.setAttribute('uv',new THREE.BufferAttribute(uv,2))
 return n
}
// Nine-ring dao blade in weapon space: handle axis = +Z from the guard, spine +Y, edge -Y, flats +-X.
function r3h6Blade(z0,len,lod){
 const ns=lod==='hi'?26:lod==='run'?14:8,th=.48
 return r3h6Loft(ns,6,t=>z0+len*t,(i,t,s)=>{
  // spine height and edge depth (blade 3.2 wide at the guard -> 4.5 near the clipped, slightly upswept tip)
  const clip=t>.84?(t-.84)/.16:0,tip=.35,ys=1.05+(tip-1.05)*Math.pow(clip,1.2),eb=-(2.15+1.35*Math.pow(Math.min(t,.84),1.3)),ye=eb+(tip-eb)*Math.pow(clip,1.8)
  const tk=th*(1-.8*clip)+.02
  s[0]=tk*.5;s[1]=ys;s[2]=-tk*.5;s[3]=ys;s[4]=-tk*.48;s[5]=ys-.45;s[6]=-tk*.12;s[7]=ye*.55+ys*.45;s[8]=0;s[9]=ye;s[10]=tk*.12;s[11]=ye*.55+ys*.45
 })
}
// drop triangles (indexed geometry) whose centroid satisfies cut(x,y,z)
function r3h6Cut(g,cut){
 const I=g.index.array,P=g.attributes.position,keep=[]
 for(let i=0;i<I.length;i+=3){const a=I[i],b=I[i+1],c=I[i+2]
  const x=(P.getX(a)+P.getX(b)+P.getX(c))/3,y=(P.getY(a)+P.getY(b)+P.getY(c))/3,z=(P.getZ(a)+P.getZ(b)+P.getZ(c))/3
  if(!cut(x,y,z))keep.push(a,b,c)}
 g.setIndex(keep)
 return g
}

// ---------- model ----------
function r3h6Model(opts){
 opts=opts||{}
 const K=r3Art.kit,lod=opts.lod==='lo'||opts.lod==='hi'?opts.lod:'run',hi=lod==='hi',lo=lod==='lo',dark=!!opts.dark
 const P=r3h6Pal[dark?'dark':'hero']
 const S=dark?K.set({lod,rim:P.rim,rimStrength:hi?.45:.75,rimPower:2.6}):K.set({lod,style:'wuxia'})
 const R=K.rig({height:70,heads:8,shoulders:.98,hips:1})
 const H=R.H,j=R.j,root=R.root
 root.name='r3h6Yan'
 const parts=[]   // {g (rest root space, skinned), k (material key), c (colour)}
 const T4=new THREE.Matrix4(),T5=new THREE.Matrix4(),E1=new THREE.Euler(),Q1=new THREE.Quaternion(),V1=new THREE.Vector3(),V2=new THREE.Vector3(),One=new THREE.Vector3(1,1,1)
 const M=(x,y,z,rx,ry,rz,s)=>{E1.set(rx||0,ry||0,rz||0);Q1.setFromEuler(E1);V1.set(x||0,y||0,z||0);V2.set(s||1,s||1,s||1);return new THREE.Matrix4().compose(V1,Q1,V2)}
 const take=(mesh,k,c)=>{if(!mesh)return;root.remove(mesh);parts.push({g:mesh.geometry,k,c})}
 // ---- extra bones (weapon follows the right fist; rings hang from the spine holes; left-hand shape switch) ----
 const extra=[],xi={}
 const bone=(name,parent,x,y,z)=>{const b=new THREE.Bone();b.name='r3h6'+name;b.position.set(x||0,y||0,z||0);parent.add(b);xi[name]=R.bones.length+extra.length;extra.push(b);return b}
 const hlod=lod==='hi'?'hi':'lo',handR=K.hand({side:'R',pose:'grip',gripR:.62,len:6.6,female:true,lod:hlod})
 const gp=handR.userData.grip.p
 const wpn=bone('wpn',root)
 const ringZ=[],ringB=[],glowB=[]
 for(let i=0;i<9;i++){ringZ.push(6.6+i*2.35);ringB.push(bone('ring'+i,wpn,0,.42,ringZ[i]))}
 for(let i=0;i<9;i++)glowB.push(bone('glow'+i,ringB[i]))
 const lf=bone('lfist',j.handL),lp=bone('lpalm',j.handL)
 // the weapon bone's rest = the right fist's grip at rest
 K.rest(R,()=>{T4.copy(j.handR.matrixWorld).multiply(T5.makeTranslation(gp[0],gp[1],gp[2]));T4.decompose(wpn.position,wpn.quaternion,V2)})
 const restW=b=>K.rest(R,()=>{root.updateMatrixWorld(true);return b.matrixWorld.clone()})
 const rigid=(b,geo,local,k,c)=>{ // geometry in bone space (optionally x local matrix) -> root rest space, weight 1 on b
  const W=restW(b);if(local)W.multiply(local)
  const g=K.merge([[geo,W]],{dispose:true}),n=g.attributes.position.count,bi=b.isBone&&R.bones.indexOf(b)>=0?R.bones.indexOf(b):xi[b.name.slice(4)]
  const SI=new Uint16Array(n*4),SW=new Float32Array(n*4);for(let i=0;i<n;i++){SI[i*4]=bi;SW[i*4]=1}
  g.setAttribute('skinIndex',new THREE.BufferAttribute(SI,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(SW,4))
  parts.push({g,k,c});return g}
 const seg=n=>K.seg(n,lod)
 const robeBones=['hips','spine','chest','neck','thighL','shinL','thighR','shinR']
 const dummy=S.mat('basic',{color:'#808080',tex:false})

 // ---- legs: trousers tucked into knee boots ----
 for(const s of ['L','R']){
  take(K.limb(R,{chain:['thigh'+s,'shin'+s],r:[[0,3.9],[.55,3.1],[.9,2.7],[1,2.45]],post:3.2,pre:1,material:dummy,lod}),'trou',P.trou)
  take(K.limb(R,{chain:['shin'+s,'foot'+s],r:[[0,2.35],[.05,2.72],[.14,2.66],[.5,2.42],[.82,2.06],[1,1.98]],material:dummy,lod}),'boot',P.boot)
  rigid(j['shin'+s],new THREE.TorusGeometry(2.78,.42,lo?4:6,seg(16)),M(0,-1.3,0,Math.PI/2,0,0),'boot',P.bootCuff)
  const ft=K.roundBox(3.3,2.6,7.8,1.1,lo?1:3);rigid(j['foot'+s],ft,M(0,-1.85,1.9),'boot',P.boot)
 }
 // ---- arms: narrow riding sleeves, leather bracers, finger hands ----
 for(const s of ['L','R']){
  take(K.limb(R,{chain:['arm'+s,'fore'+s,'hand'+s],r:[[0,2.45],[.08,2.6],[.3,2.3],[.48,1.98],[.56,1.92],[.92,1.62],[1,1.5]],pre:1.3,sz:.95,material:dummy,lod}),'robe',P.robe)
  rigid(j['fore'+s],K.lathe([[2.02,-2.3],[2.3,-2.8],[2.22,-6],[2.02,-9.4],[1.84,-10.4]],seg(14)),null,'leather',P.bracer)
  if(!lo)rigid(j['fore'+s],new THREE.TorusGeometry(2.08,.16,4,seg(14)),M(0,-9.5,0,Math.PI/2,0,0),'brass',P.rivet)
 }
 rigid(j.handR,handR,null,'skin',P.skin)
 rigid(lf,K.hand({side:'L',pose:'fist',len:6.6,female:true,lod:hlod}),null,'skin',P.skin)
 rigid(lp,K.hand({side:'L',pose:'palm',len:6.6,female:true,lod:hlod}),null,'skin',P.skin)
 // neck
 // wave 8: slim neck. hi = skinned kit neck; run/lo merge 'skin' into the cloth slot, so the head carries a rigid skin neck
 const v3=K.version>=3&&!!K.neck&&!!K.templeHair
 if(!v3)take(K.limb(R,{chain:['chest','neck','head'],r:[[0,3.1],[.45,2.15],[.7,2.0],[1,1.9]],sz:.95,post:1.2,material:dummy,lod,bones:['chest','neck','head']}),'skin',P.skin)
 else if(hi)take(K.neck(R,{sex:'f',r:1.4,material:dummy,lod}),'skin',P.skin)
 // ---- robe (knee length, side slits) ----
 const rb=K.robe(R,{material:dummy,hem:.25,folds:12,depth:.006,lap:.0025,shoulders:1.0,chest:1.02,flare:1.1,lod,cols:hi?56:lo?16:28,rows:hi?40:lo?10:18})
 const slitTop=31.5
 r3h6Cut(rb.body.geometry,(x,y,z)=>y<slitTop&&Math.abs(Math.abs(Math.atan2(x,z))-Math.PI/2)<(hi?.075:.11))
 take(rb.body,'robe',P.robe)
 const neckY=rb.shape.neck
 // ---- leather vest (outer layer, V opening, rivet rows) ----
 const vs=K.robe(R,{material:dummy,hem:.505,depth:0,lap:.003,layer:.55,shoulders:1.03,chest:1.05,lod,cols:hi?56:lo?16:28,rows:hi?16:lo?5:8})
 r3h6Cut(vs.body.geometry,(x,y,z)=>{const a=Math.abs(Math.atan2(x,z));return a<.3&&y<neckY-.02*H})
 take(vs.body,'vest',P.vest)
 if(!lo){const rv=[],q=[0,0,0],n=[0,0,0]
  for(const sg of [1,-1])for(const a0 of hi?[.5,.78]:[.62])for(let y=38.4;y<50.5;y+=hi?2.2:3.2){vs.surf(sg*a0,y,q,n)
   const sp=new THREE.SphereGeometry(.3,hi?6:4,hi?4:3);rv.push([sp,M(q[0]+n[0]*.15,q[1],q[2]+n[2]*.15)])}
  const m=R.skin(K.merge(rv,{dispose:true}),dummy,{bones:robeBones,power:3});take(m,'brass',P.rivet)}
 // ---- round collar + ivory inner collar ----
 {const nkG=new THREE.TorusGeometry(1,.16,lo?4:8,seg(28));nkG.scale(3.25,3.1,3.1);nkG.rotateX(Math.PI/2)
  const ny=neckY+.75,zc=.15
  const cg=K.merge([[nkG,M(0,ny,zc)]],{dispose:true});take(R.skin(cg,dummy,{bones:['chest','neck'],power:4}),'robe',P.robe)
  const ig=new THREE.TorusGeometry(2.72,.34,lo?4:6,seg(24));ig.scale(1,1.0,1);ig.rotateX(Math.PI/2)
  const ig2=K.merge([[ig,M(0,ny+.55,zc+.05)]],{dispose:true});take(R.skin(ig2,dummy,{bones:['chest','neck'],power:4}),'inner',P.inner)}
 // ---- sash (accent) + belt + tally + flask ----
 const sa=K.sash(R,{material:dummy,tailMat:S.mat('matte',{color:P.sash,side:'double',repeat:2,lod,dye:.2}),knotMat:dummy,w:.05,thick:.5,knotAng:.95,
  tails:hi?2:lo?0:1,tailLen:.31,tailW:.036,lod})
 take(sa.band,'sash',P.sash);take(sa.knot,'sash',P.sash)
 const bl=K.sash(R,{material:dummy,y:38.7,w:.022,thick:.62,knot:false,tails:0,lod});take(bl.band,'leather',P.belt)
 {const vsh=vs.shape,a=-.62,y=37.8,x=Math.sin(a)*(vsh.rx(y)+1),z=Math.cos(a)*(vsh.rz(y)+1)
  const tok=K.roundBox(1.7,2.5,.32,.3,lo?1:2);rigid(j.hips,tok,M(x,y-36.4-1.8,z,0,a,0),'brass',P.bronze)
  const cord=new THREE.CylinderGeometry(.12,.12,1.6,4);rigid(j.hips,cord,M(x,y-36.4-.2,z),'leather',P.belt)
  if(!lo){const a2=-2.25,x2=Math.sin(a2)*(vsh.rx(36)+1.6),z2=Math.cos(a2)*(vsh.rz(36)+1.6)
   const fl=K.lathe([[0,-3.4],[1.1,-3.2],[1.55,-2],[1.45,-.4],[.75,.6],[.55,1.6],[.6,2.1],[0,2.2]],seg(12));rigid(j.hips,fl,M(x2,-1.6,z2,.12,0,-.1),'leather',P.flask)
   const st=new THREE.CylinderGeometry(.22,.22,.9,6);rigid(j.hips,st,M(x2,.85,z2),'brass',P.bronze)}}
 // ---- left pauldron (shaped leather, two lames, rivets) ----
 {const dm=K.lathe([[0,1.9],[1.6,1.78],[2.9,1.15],[3.65,-.1],[3.85,-2.3]],seg(16));dm.scale(1.0,1,1.12)
  rigid(j.armL,dm,M(.35,.6,0,0,0,.28),'vest',P.vest)
  const lm=K.lathe([[3.7,0],[3.95,-.35],[3.95,-1.5],[3.7,-1.7]],seg(16));lm.scale(1,1,1.1);rigid(j.armL,lm,M(.75,-1.9,0,0,0,.2),'vest',P.vest)
  if(!lo)for(let i=0;i<3;i++){const sp=new THREE.SphereGeometry(.3,6,4);const a=-.6+i*.6;rigid(j.armL,sp,M(.35+Math.cos(a)*.1+3.2*Math.sin(.28),.6+.8,Math.sin(a)*3.4),'brass',P.rivet)}}
 // ---- half-cloak: dark wool pinned at the left shoulder (verlet sheet) + bronze brooch ----
 const cloakM=S.mat('linen',{color:P.cloak,side:'double',lod,repeat:2})
 const pins=hi?[[9.6,8.4,1.4],[7.6,9.6,-3.4],[2.6,9.1,-6.1]]:[[9.2,8.8,-.4],[2.8,9.1,-6.1]]
 const cloak=R.cloth({anchor:'chest',cols:pins.length,rows:hi?9:lo?5:7,len:35,pins,material:cloakM,stiff:.02,wind:.8,damp:.95,dir:[0,-1,-.22],bend:.35})
 cloak.mesh.castShadow=hi
 {const br=new THREE.CylinderGeometry(1.05,1.05,.42,seg(12));rigid(j.chest,br,M(pins[0][0]-.4,pins[0][1]-.6,pins[0][2]+1.2,Math.PI/2,0,0),'brass',P.bronze)}
 // ---- head: sculpted face, hair cap, high bun with thong + pin, temple strands, braid ----
 // wave 8 face (W8/FACES.md): level sharp eyes, sword brows, a confident half-smile, wind-reddened cheeks, thin pale chin
 // scar, painted peaked hairline under a side-swept fringe, short temple hair blown back
 if(v3&&K.expressions&&!K.expressions.r3h6bold)K.expressions.r3h6bold={browIn:.0,browUp:.005,eye:.96,smile:.06,mw:1.02,asym:.04,open:0}
 const HK=K.headKit(Object.assign({set:S,lod,sex:'f',age:.48,build:.78,jaw:.84,square:2.35,chin:.86,cheek:1.0,browH:.62,eyeTilt:.12,lipFull:1.02,
  skin:P.skin,iris:P.iris,brow:P.brow,lip:P.lip,blush:P.blush,scar:P.scar,eyeGlow:dark?'#ff3b30':undefined,seed:61},v3?{age:.4,eye:'sharp',browStyle:'sword',expr:'r3h6bold',
  makeup:dark?'smoke':'none',scar:'chin',blushK:1.15,hair:P.hair,hairline:'peak',fringe:'side',sideburns:.5,neck:hi?undefined:{r:1.4,len:4.2}}:{}))
 const HY=v3?-1.3:-.6,hg=HK.group;hg.position.set(0,HY,.3);j.head.add(hg)
 const HM=M(0,HY,.3),HP=HK.anchors.P,sf=HK.anchors.surf,q=[0,0,0],nn=[0,0,0]
 const hm=(g,m)=>rigid(j.head,g,m?new THREE.Matrix4().multiplyMatrices(HM,m):HM,'hair',P.hair)
 if(v3)hm(K.merge([K.hairCap(HK.geo,{lod,grooves:lo?0:30}),K.fringe(HK.geo,{style:'side',lod:lo?'run':lod,seed:61})].concat(lo?[]:[K.templeHair(HK.geo,{n:1,lod,w:.8})]),{dispose:true}))
 else hm(K.hairCap(HK.geo,{line:'mid',lod,grooves:lo?0:30}))
 sf(Math.PI,.93,q,nn)
 const bunP=[q[0]+nn[0]*.2,q[1]+nn[1]*.2,q[2]+nn[2]*.2],bunA=Math.atan2(-nn[2],nn[1])  // tilt back along the skull normal
 hm(K.topknot({r:1.75,h:2.5,style:'bun',grooves:lo?0:9,segs:seg(16)}),M(bunP[0],bunP[1],bunP[2],-bunA*.7,0,0))
 {const th=new THREE.TorusGeometry(1.62,.24,lo?4:6,seg(14));th.rotateX(Math.PI/2);rigid(j.head,th,new THREE.Matrix4().multiplyMatrices(HM,M(bunP[0],bunP[1]+.35,bunP[2],-bunA*.7,0,0)),'leather',P.thong)
  if(!lo){const pin=K.hairpin({len:6.2,r:.13,head:'plain'});rigid(j.head,pin,new THREE.Matrix4().multiplyMatrices(HM,M(bunP[0]+.2,bunP[1]+1.2,bunP[2]-.2,0,.35,.12)),'brass',P.bronze)}}
 if(!lo&&!v3){const roots=[];for(const sg of [1,-1])for(let k=0;k<(hi?2:1);k++){sf(sg*(1.0+k*.12),.7-k*.04,q,nn)
   roots.push({p:[q[0]+nn[0]*.2,q[1],q[2]+nn[2]*.2],d:[sg*.3,-1,-.7],len:3.4+k*.7,w:.5})}
  const sgeo=K.strands({roots,center:[0,HP.h*.55,0],segs:4,gravity:.15,taper:.25});rigid(j.head,sgeo,HM,'hairc',P.hair)}
 const hairCards=S.mat('hair',{color:P.hair,cards:true,lod})
 const bp=[bunP[0],bunP[1]+HY-.5,bunP[2]+.3-1.3]
 const headCol={obj:j.head,a:[0,3.6,.2],r:4.1}
 const braidO={anchor:'head',pins:[bp],rows:hi?8:lo?4:6,len:17,width:2.1,taper:.6,material:hairCards,bend:.6,stiff:.04,damp:.94,dir:[0,-1,-.42],colliders:R.colliders.concat([headCol])}
 const braid=R.cloth(Object.assign({side:[1,0,0]},braidO))
 if(hi)R.cloth(Object.assign({side:[0,0,1]},braidO,{width:1.7}))
 // ---- the nine-ring dao (weapon space: grip centre at the origin, blade +Z, spine +Y) ----
 {const bz=3.9,blen=30
  rigid(wpn,r3h6Blade(bz,blen,lod),null,'steel',P.steel)
  // darker forged spine strip on both flats
  const sp=new THREE.BoxGeometry(.52,.5,blen*.82,1,1,1);rigid(wpn,sp,M(0,.82,bz+blen*.41),'iron',P.spine)
  // holes (dark plugs) + guard + grip wraps + pommel ring + cord tassel
  if(!lo){const hl=[];for(let i=0;i<9;i++){const c=new THREE.CylinderGeometry(.32,.32,.56,6);hl.push([c,M(0,.42,ringZ[i],0,0,Math.PI/2)])}
   rigid(wpn,K.merge(hl,{dispose:true}),null,'iron',P.iron)}
  const gd=new THREE.CylinderGeometry(2.35,2.35,.6,seg(18));rigid(wpn,gd,M(0,-.25,3.4,Math.PI/2,0,0),'iron',P.iron)
  const gr=K.lathe(hi?[[.5,-5.2],[.66,-4.9],[.6,-4.2],[.68,-3.6],[.6,-2.9],[.68,-2.3],[.6,-1.6],[.68,-1],[.6,-.3],[.68,.4],[.6,1.1],[.68,1.7],[.62,2.5],[.75,3.1]]:[[.55,-5.2],[.66,-4.6],[.66,2.6],[.75,3.1]],seg(10))
  rigid(wpn,gr,M(0,0,0,Math.PI/2,0,0),'grip',P.grip)
  const pm=new THREE.TorusGeometry(.95,.25,lo?4:6,seg(12));rigid(wpn,pm,M(0,0,-6.2,0,Math.PI/2,0),'iron',P.iron)
  if(!lo){const ts=K.tassel(5,.42,hi?10:6);rigid(wpn,ts,M(0,-.95,-6.4,0,0,0),'sash',P.sash)}
  // nine brass rings (+ their lit twins, scaled to 0 until the art's ring count reaches them)
  for(let i=0;i<9;i++){const rg=new THREE.TorusGeometry(.82,.14,lo?3:5,seg(10));rigid(ringB[i],rg,M(0,-.68,0),'brass',P.rivet)
   if(!lo){const gg=new THREE.TorusGeometry(.84,.19,4,seg(10));rigid(glowB[i],gg,M(0,-.68,0),'glow',P.ringGlow)}}
 }
 // ---- materials / merge ----
 const MAT={
  robe:()=>S.mat('matte',{color:P.robe,side:'double',repeat:3,dye:.1,lod}),
  inner:()=>S.mat('linen',{color:P.inner,lod}),
  trou:()=>S.mat('linen',{color:P.trou,lod}),
  boot:()=>S.mat('leather',{color:P.boot,repeat:2,lod}),
  vest:()=>S.mat('leather',{color:P.vest,side:'double',repeat:2,lod}),
  leather:()=>S.mat('leather',{color:P.belt,repeat:2,lod}),
  grip:()=>S.mat('leather',{color:P.grip,repeat:3,lod}),
  sash:()=>S.mat('matte',{color:P.sash,side:'double',repeat:2,dye:.2,lod}),
  skin:()=>S.mat('skin',{color:P.skin,lod}),
  hair:()=>S.mat('hair',{color:P.hair,lod}),
  hairc:()=>hairCards,
  brass:()=>S.mat('metal',{color:P.rivet,finish:'engraved',rough:.5,lod}),
  steel:()=>S.mat('metal',{color:P.steel,finish:'polished',lod}),
  iron:()=>S.mat('metal',{color:P.iron,finish:'hammered',lod}),
  glow:()=>S.mat('metal',{color:P.rivet,emissive:P.ringGlow,glow:.55,rough:.4,tex:false,lod})
 }
 const metalK={brass:1,steel:1,iron:1}
 const groups=new Map()
 for(const pt of parts){
  const gk=hi?pt.k:pt.k==='glow'?'glow':metalK[pt.k]?'metal':'cloth'
  let L=groups.get(gk);if(!L){L=[];groups.set(gk,L)}
  if(!hi){const n=pt.g.attributes.position.count,C=new Float32Array(n*3),c=new THREE.Color(pt.c);for(let i=0;i<n;i++){C[i*3]=c.r;C[i*3+1]=c.g;C[i*3+2]=c.b}pt.g.setAttribute('color',new THREE.BufferAttribute(C,3))}
  L.push(pt.g)
 }
 const skel=K.rest(R,()=>{root.updateMatrixWorld(true);return new THREE.Skeleton(R.bones.concat(extra))})
 const meshes={}
 for(const [gk,L] of groups){
  const g=K.merge(L,{dispose:true})
  const mat=hi||gk==='glow'?MAT[gk]():gk==='metal'?S.mat('metal',{color:'#ffffff',vc:true,finish:'polished',rough:.42,lod}):
   S.mat('matte',{color:'#ffffff',vc:true,side:'double',repeat:3,lod})
  const m=new THREE.SkinnedMesh(g,mat)
  K.rest(R,()=>{root.add(m);m.updateMatrixWorld(true);m.bind(skel,m.matrixWorld)})
  m.frustumCulled=false;m.castShadow=gk!=='glow';m.name='r3h6:'+gk
  if(gk==='glow'){m.userData.noGhost=true;m.userData.noInk=true}
  meshes[gk]=m
 }
 dummy.dispose()
 if(!hi){root.traverse(o=>{if(o.isMesh&&o!==meshes.cloth)o.userData.noInk=true});K.outline(root,S,'#2a2420',lo?.5:.35)}
 root.traverse(o=>{if(o.isMesh&&!o.userData.r3rInk)o.castShadow=true})
 for(const b of glowB)b.scale.setScalar(0)

 // ================= STATE + HOOKS =================
 const st={R,K,S,P,lod,hi,lo,dark,game:!!opts.game,wpn,ringB,glowB,lf,lp,gp,glowMesh:meshes.glow||null,
  T:new Float32Array(r3h6N),C:new Float32Array(r3h6N),B:new Float32Array(r3h6N),init:false,
  ringA:new Float32Array(9),ringV:new Float32Array(9),lit:0,litK:new Float32Array(9),prevRings:0,
  sT:9,sDur:.6,spinT:9,flinch:0,lastF:0,mode:'idle',
  m1:new THREE.Matrix4(),m2:new THREE.Matrix4(),m3:new THREE.Matrix4(),q1:new THREE.Quaternion(),q2:new THREE.Quaternion(),
  q3:new THREE.Quaternion(),v1:new THREE.Vector3(),v2:new THREE.Vector3(),v3:new THREE.Vector3(),e1:new THREE.Euler(),
  plantP:new THREE.Vector3(-7.5,31,11.5),plantQ:new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI/2,0,.25)),one:new THREE.Vector3(1,1,1)}
 const ud=root.userData
 ud.mode='idle';ud.hand=j.handR;ud.weapon=wpn;ud.r3h6=st
 ud.pose=(t,mode,dt)=>r3h6Pose(st,t,mode||'idle',dt||0)
 ud.poseSelf=ud.pose
 ud.update=(dt,t)=>r3h6Pose(st,t,ud.mode||'idle',dt||0)
 ud.strike=dur=>{st.sT=0;st.sDur=Math.max(.45,Math.min(.75,(dur||.25)*2.6))}
 ud.roar=()=>{st.spinT=0}
 ud.fx=(f,sh)=>{f=f||0;sh=sh||0
  if(f>.5&&st.lastF<=.5)st.flinch=1
  st.lastF=f
  if(f>0)S.flash(Math.min(1,f)*.85,P.flash);else if(sh>0)S.flash(sh*.28,P.ghost);else S.flash(0)}
 ud.fade=a=>{S.fade(a==null?1:Math.max(0,Math.min(1,a)))}
 ud.makeGhost=()=>K.makeGhost(root,{color:P.ghost,opacity:.4})
 ud.syncGhost=gh=>K.syncGhost(gh)
 let gone=false
 ud.dispose=()=>{if(gone)return;gone=true;K.free(root,S,R)}
 root.flash=f=>ud.fx(f,0);root.fade=ud.fade;root.dispose=ud.dispose
 r3h6Pose(st,0,'idle',0)
 return root
}

// ---------------------------------------------------------------------------------------------------------------
// posing (zero allocation)
function r3h6SS(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
function r3h6W(T,o,x,y,z){T[o]=x;T[o+1]=y;T[o+2]=z}
// absolute arm targets + additive torso/leg offsets for one mode
function r3h6Target(T,mode,t,run){
 T.fill(0)
 const br=Math.sin(t*Math.PI*.5)
 if(mode==='run'){
  const s=Math.sin(t*2.7*Math.PI*2)
  // sabre held low and back, off-hand swings
  r3h6W(T,15,.62+.08*s,.1,-.16);r3h6W(T,18,-.32,0,0);r3h6W(T,21,.55,0,0);r3h6W(T,r3h6WP,1.55,0,0)
  r3h6W(T,3,-.55*s+.1,0,.14);r3h6W(T,6,-.75-.25*Math.max(0,-s),0,0)
  r3h6W(T,r3h6CH,0,-.12,0)
 }else if(mode==='dash'){
  // shoulder-first rush, blade swept out horizontal at the right side
  r3h6W(T,15,-.2,.1,-1.4);r3h6W(T,18,-.2,0,0);r3h6W(T,21,0,0,-.2);r3h6W(T,r3h6WP,-.35,0,0)
  r3h6W(T,3,-.9,0,.25);r3h6W(T,6,-1.2,0,0)
  r3h6W(T,r3h6CH,.05,.38,0);r3h6W(T,r3h6SP,.1,0,0)
 }else if(mode==='victory'){
  // sabre planted point-down; right fist in the left palm before the chest
  r3h6W(T,15,-.26,.63,.23);r3h6W(T,18,-1.79,0,0);r3h6W(T,21,0,0,0)
  r3h6W(T,3,-.15,-.8,.12);r3h6W(T,6,-1.76,0,0);r3h6W(T,9,0,0,0)
  T[r3h6PL]=1;T[r3h6PM]=1
  r3h6W(T,r3h6HD,.1,0,0);r3h6W(T,r3h6CH,.06,0,0)
 }else if(mode==='defeat'){
  // one knee down, leaning on the grounded sabre
  r3h6W(T,15,-.95,0,-.12);r3h6W(T,18,-.6,0,0);r3h6W(T,21,.35,0,0);r3h6W(T,r3h6WP,1.95,0,0)
  r3h6W(T,3,-.35,0,.1);r3h6W(T,6,-.9,0,0)
  r3h6W(T,r3h6HD,.25,0,0)
 }else{ // idle (and lobby 'stance'): sabre resting on the right shoulder, left fist on the hip
  r3h6W(T,15,.09,.18,-.25);r3h6W(T,18,-2.44,0,0);r3h6W(T,21,0,0,.08);r3h6W(T,r3h6WP,-.43,0,0)
  r3h6W(T,3,.85,-.55,.78);r3h6W(T,6,-1.74,0,0);r3h6W(T,9,0,0,0)
  r3h6W(T,r3h6CH,.02*br,.06,0);r3h6W(T,r3h6HD,0,-.08,0)
  r3h6W(T,r3h6TL,0,0,.06);r3h6W(T,r3h6TR,0,0,-.06)
 }
}
// heavy diagonal cleave: windup high over the right shoulder -> cut down across to the left (u 0..1)
function r3h6Strike(T,u){
 T.fill(0)
 const a=r3h6SS(.0,1,u),b=1-a
 r3h6W(T,15,b*-2.55+a*-1.05,b*.25+a*-.15,b*-.55+a*.62);r3h6W(T,18,b*-.95+a*-.12,0,0);r3h6W(T,21,b*.25+a*-.1,0,b*.1+a*-.25);r3h6W(T,r3h6WP,b*.9+a*.15,0,0)
 r3h6W(T,3,b*-.6+a*.35,0,b*.25+a*.45);r3h6W(T,6,b*-1.3+a*-.6,0,0)
 r3h6W(T,r3h6CH,b*-.06+a*.18,b*-.55+a*.7,0);r3h6W(T,r3h6SP,b*-.05+a*.18,b*-.15+a*.22,0);r3h6W(T,r3h6HP,0,b*-.2+a*.3,0)
 r3h6W(T,r3h6HD,0,b*.3+a*-.45,0)
}
function r3h6Pose(st,t,mode,dt){
 const R=st.R,j=R.j,T=st.T,C=st.C,B=st.B
 if(mode==='stance')mode='idle'
 const base=mode==='attack'?'idle':mode==='victory'||mode==='defeat'||mode==='run'||mode==='dash'?mode:'idle'
 // strike / attack / spin timers
 if(dt>0){st.sT+=dt;st.spinT+=dt;st.flinch=Math.max(0,st.flinch-dt*4.5)}
 let ph=-1,env=0
 if(mode==='attack'&&st.sT>=st.sDur)ph=(t*1.25)%1
 else if(st.sT<st.sDur&&mode!=='dash'&&mode!=='victory'&&mode!=='defeat')ph=st.sT/st.sDur
 if(ph>=0)env=r3h6SS(0,.14,ph)*(1-r3h6SS(.72,1,ph))
 // ring count from the art (in-run only) -> lit rings; roar = count falling from >= 6 to 0
 if(st.game&&!st.dark){
  let n=0
  try{const ws=typeof artRun!=='undefined'&&artRun&&artRun.ws?artRun.ws.ringdao||artRun.ws.gallop||artRun.ws.gate:null;n=ws&&typeof ws.rings==='number'?ws.rings|0:0}catch(e){n=0}
  if(st.prevRings>=6&&n===0&&st.spinT>.7)st.spinT=0
  st.prevRings=n;st.lit=n
 }
 const spin=st.spinT<.6?st.spinT/.6:-1
 // targets
 r3h6Target(T,base,t)
 if(env>0){r3h6Strike(B,r3h6SS(.2,.46,ph));for(let i=0;i<r3h6N;i++)T[i]+=(B[i]-T[i])*env;T[r3h6PL]=0;T[r3h6PM]=0}
 if(spin>=0){const e=Math.sin(Math.PI*Math.min(1,spin*1.15))
  T[15]+=(-.15-T[15])*e;T[16]+=(0-T[16])*e;T[17]+=(-1.45-T[17])*e;T[18]+=(-.1-T[18])*e;T[r3h6WP]+=(0-T[r3h6WP])*e
  T[3]+=(0-T[3])*e;T[5]+=(1.2-T[5])*e;T[6]+=(-.3-T[6])*e}
 if(st.flinch>0){const f=st.flinch;T[r3h6SP]-=.22*f;T[r3h6CH]-=.12*f;T[r3h6HD]-=.25*f;T[3]+=.25*f;T[15]+=.2*f}
 // smooth
 const k=!st.init?1:dt>0?1-Math.exp(-dt*(env>0||spin>=0?24:11)):0
 st.init=true
 for(let i=0;i<r3h6N;i++)C[i]+=(T[i]-C[i])*k
 // kit base (legs, spine, hips) then own overrides
 R.animate(base==='idle'&&env>.05?'attack':base,t,dt,{weapon:'none',attack:ph>=0?ph:0,speed:1,lean:.28,freq:2.55})
 for(let i=0;i<8;i++){const o=i*3;j[r3h6AJ[i]].rotation.set(C[o],C[o+1],C[o+2])}
 R.add('chest',C[r3h6CH],C[r3h6CH+1],C[r3h6CH+2]);R.add('spine',C[r3h6SP],C[r3h6SP+1],C[r3h6SP+2])
 R.add('hips',C[r3h6HP],C[r3h6HP+1]+(spin>=0?Math.PI*2*r3h6SS(0,1,spin):0),C[r3h6HP+2]);R.add('head',C[r3h6HD],C[r3h6HD+1],C[r3h6HD+2])
 R.add('thighL',C[r3h6TL],C[r3h6TL+1],C[r3h6TL+2]);R.add('thighR',C[r3h6TR],C[r3h6TR+1],C[r3h6TR+2])
 // left hand shape: fist (default) / open palm (salute)
 const pm=C[r3h6PM]>.5?1:0;st.lf.scale.setScalar(1-pm||1e-4);st.lp.scale.setScalar(pm||1e-4)
 // weapon: follow the right fist (grip) or the planted pose
 const w=st.wpn,root=R.root
 j.handR.updateWorldMatrix(true,false)
 st.m1.copy(root.matrixWorld).invert().multiply(j.handR.matrixWorld)
 st.m2.makeTranslation(st.gp[0],st.gp[1],st.gp[2]);st.m1.multiply(st.m2)
 st.e1.set(C[r3h6WP],C[r3h6WP+1],C[r3h6WP+2]);st.m2.makeRotationFromEuler(st.e1);st.m1.multiply(st.m2)
 st.m1.decompose(w.position,w.quaternion,st.v1)
 const pl=C[r3h6PL]
 if(pl>.001){w.position.lerp(st.plantP,pl);w.quaternion.slerp(st.plantQ,pl)}
 // rings: hang by gravity around their hole axis (weapon X), springy, rattle on strikes
 root.getWorldQuaternion(st.q1);st.q1.multiply(w.quaternion).invert()
 st.v2.set(0,-1,0).applyQuaternion(st.q1)
 const tgt=Math.atan2(-st.v2.z,-st.v2.y),hang=Math.hypot(st.v2.y,st.v2.z),rat=env>0&&ph>.2&&ph<.6?.55:spin>=0?.4:0
 for(let i=0;i<9;i++){
  let a=st.ringA[i],v=st.ringV[i]
  if(dt>0){let d=tgt-a;d=Math.atan2(Math.sin(d),Math.cos(d))
   v+=(d*hang*90-v*7)*Math.min(dt,.05);a+=v*Math.min(dt,.05);st.ringA[i]=a;st.ringV[i]=v}
  else if(!st.lit0){a=st.ringA[i]=tgt}
  st.ringB[i].rotation.set(a+(rat?Math.sin(t*97+i*2.1)*rat:0),0,0)
  // lit rings (warm brass glow), eased in/out
  const on=i<st.lit?1:0,lk=st.litK[i]+(on-st.litK[i])*(dt>0?Math.min(1,dt*10):1);st.litK[i]=lk
  st.glowB[i].scale.setScalar(lk>.02?1.02+.06*lk:1e-4)
 }
 st.lit0=true
 if(st.glowMesh)st.glowMesh.visible=st.lit>0||st.litK[0]>.02
 R.update(dt)
}

if(r3h6Ok){window.r3h6Model=r3h6Model;if(r3h6Enabled)r3Art.heroes[6]=r3h6Model}
