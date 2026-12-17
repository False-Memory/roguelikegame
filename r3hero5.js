// r3hero5.js — Lu Mo 陆墨 "the Ink Judge" (Judge's Brush): high-detail hero 5 (wave 7 expansion). Prefix r3h5.
// Registers r3Art.heroes[5]=r3h5Build(opts) -> THREE.Group ~70 tall, feet y=0, facing +Z (HERO CONTRACT, SPEC3D wave 6).
// opts.lod 'hi' (lobby) | 'run' (in-run) | 'lo' (rival / far); opts.dark = the rival ("Soot Judge": ash robe, soot borders,
// oxblood lining, red-wet brush, red eye glint; same silhouette).
// Design: EXPANSION-HEROES.md §4.5 — a scholar in an ivory lanshan with broad black borders, cinnabar-lined wide sleeves,
// black silk sash with long ends, white-jade seal, black lacquered scroll case slung left-shoulder -> right-hip, small
// black gauze crown with two ribbon tails, iron "judge's brush" (panguan bi) held like a short spear.
// Build: kit v2 rig (8 heads) + 4 extra bones (front / back hem, two sleeve pouches) driven by springs. Every garment and
// rigid part is built in rest-pose model space with vertex colours and merged into ONE SkinnedMesh per material slot
// (run/lo: cloth, skin, face, hair, hard + one ink shell + one dynamic ribbon mesh = 7 draw calls). Sash ends, crown
// ribbons and cords are kit verlet chains written every frame into that single ribbon mesh.
// userData: pose/poseSelf(t,mode,dt) update(dt,t) fx(flash,shimmer) fade(a) dispose() makeGhost() syncGhost(gh)
// strike(dur) hand (right hand bone) tip (Object3D at the brush tip) rig lod mode (lobby default 'showcase').

const r3h5Pal={skin:'#dfbc98',iris:'#2b1d15',brow:'#16110e',hair:'#15110f',hairSh:'#4a4652',inner:'#f2ede2',robe:'#ece4d2',
 robeIn:'#cbc2ae',slvIn:'#6f685c',border:'#1b1a18',lining:'#b8402c',sash:'#1b1a18',trous:'#2c2b2e',boot:'#1d1b1a',sole:'#e3dccb',crown:'#151413',
 ribbon:'#1b1a18',jade:'#e6eadb',cord:'#b8402c',pouch:'#3a2c22',scase:'#161413',cap:'#b8402c',iron:'#2b2927',brass:'#a88a4e',
 node:'#46413b',ferrule:'#d6ccb2',fur:'#6e5c48',tip:'#0d0c0b',strap:'#2e241d',rim:'#fff1dc',ghost:'#efe2c0',eyeGlow:null}
const r3h5DarkPal=Object.assign({},r3h5Pal,{iris:'#5a1010',hair:'#0e0c0b',hairSh:'#3a2a2a',inner:'#57504b',robe:'#4b4542',
 robeIn:'#322d2b',slvIn:'#1e1b1a',border:'#141110',lining:'#6e1a1c',sash:'#141110',trous:'#1a1716',boot:'#121010',sole:'#3a3533',crown:'#0e0c0b',
 ribbon:'#141110',jade:'#5e5852',cord:'#6e1a1c',pouch:'#241a16',scase:'#0e0c0b',cap:'#6e1a1c',iron:'#2a2624',brass:'#4a3c30',
 node:'#221e1c',ferrule:'#4a4440',fur:'#3a1612',tip:'#9a1410',strap:'#1a1412',rim:'#c0392f',ghost:'#ff5a4a',eyeGlow:'#ff3b30'})
const r3h5T=window.THREE?{v:new THREE.Vector3(),a:new THREE.Vector3(),b:new THREE.Vector3(),c:new THREE.Vector3(),d:new THREE.Vector3(),
 n:new THREE.Vector3(),s:new THREE.Vector3(),m:new THREE.Matrix4(),inv:new THREE.Matrix4(),q:new THREE.Quaternion(),e:new THREE.Euler(),
 c1:new THREE.Color(),c2:new THREE.Color(),one:new THREE.Vector3(1,1,1)}:null

function r3h5SS(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
// colour attribute: colour a everywhere, blended toward b by k=f(i,P,UV) (0..1; true/false ok)
function r3h5Tint(g,a,b,f){
 const P=g.attributes.position,UV=g.attributes.uv,n=P.count,arr=new Float32Array(n*3),A=r3h5T.c1.set(a),B=r3h5T.c2.set(b||a)
 for(let i=0;i<n;i++){let k=f?+f(i,P,UV):0;k=k<0?0:k>1?1:k;arr[i*3]=A.r+(B.r-A.r)*k;arr[i*3+1]=A.g+(B.g-A.g)*k;arr[i*3+2]=A.b+(B.b-A.b)*k}
 g.setAttribute('color',new THREE.BufferAttribute(arr,3));return g
}
// add influences to a skinned geometry: f(x,y,z,out) writes up to two [boneIndex, weight] pairs into out (flat) and returns
// how many; existing weights are scaled by (1 - sum) and the 4 strongest kept.
function r3h5Reweight(g,f){
 const P=g.attributes.position,SI=g.attributes.skinIndex,SW=g.attributes.skinWeight,out=[0,0,0,0],I=[0,0,0,0,0,0],W=[0,0,0,0,0,0]
 for(let i=0;i<P.count;i++){
  const n=f(P.getX(i),P.getY(i),P.getZ(i),out);if(!n)continue
  let add=0;for(let k=0;k<n;k++)add+=out[k*2+1]
  if(add<=1e-4)continue
  add=Math.min(.95,add)
  for(let k=0;k<4;k++){I[k]=SI.array[i*4+k];W[k]=SW.array[i*4+k]*(1-add)}
  for(let k=0;k<n;k++){I[4+k]=out[k*2];W[4+k]=out[k*2+1]}
  for(let k=n;k<2;k++){I[4+k]=0;W[4+k]=0}
  // keep the 4 strongest
  for(let a=0;a<6;a++)for(let b=a+1;b<6;b++)if(W[b]>W[a]){let t=W[a];W[a]=W[b];W[b]=t;t=I[a];I[a]=I[b];I[b]=t}
  const tot=W[0]+W[1]+W[2]+W[3]||1
  for(let k=0;k<4;k++){SI.array[i*4+k]=I[k];SW.array[i*4+k]=W[k]/tot}
 }
 SI.needsUpdate=SW.needsUpdate=true
}
// inner copy of a cloth shell (lining): pushed in along -normal, faces reversed, only triangles whose 3 vertices pass keep(i)
function r3h5Lining(g,off,col,keep,col2,f2){
 const src=g.index?g:null,P=g.attributes.position,N=g.attributes.normal,n=P.count,c=g.clone()
 const cp=c.attributes.position,cn=c.attributes.normal
 for(let i=0;i<n;i++){cp.setXYZ(i,P.getX(i)-N.getX(i)*off,P.getY(i)-N.getY(i)*off,P.getZ(i)-N.getZ(i)*off);cn.setXYZ(i,-N.getX(i),-N.getY(i),-N.getZ(i))}
 const idx=[],ix=src?g.index:null,tri=ix?ix.count:n
 for(let t=0;t<tri;t+=3){const a=ix?ix.getX(t):t,b=ix?ix.getX(t+1):t+1,d=ix?ix.getX(t+2):t+2
  if(!keep||keep(a)&&keep(b)&&keep(d))idx.push(a,d,b)}
 c.setIndex(idx)
 r3h5Tint(c,col,col2,f2)
 return c
}

function r3h5Build(opts){
 opts=opts||{}
 const K=r3Art.kit
 if(!K||!(K.version>=2)||!K.headKit||!K.robe)throw new Error('r3h5: needs r3kit v2')
 const lod=opts.lod==='hi'||opts.lod==='lo'?opts.lod:'run',hi=lod==='hi',lo=lod==='lo',dark=!!opts.dark
 const P=Object.assign({},dark?r3h5DarkPal:r3h5Pal)
 if(dark)P.skin=K.mix(r3h5Pal.skin,'#8a8682',.22)
 const S=K.set({lod,style:'wuxia',rim:P.rim,rimStrength:dark?.85:hi?.2:.32,rimPower:dark?2.6:3.2})
 const root=new THREE.Group();root.name='r3h5LuMo'
 const R=K.rig({height:70,heads:8,shoulders:.95,hips:1})
 root.add(R.root)
 const H=R.H
 // extra bones (created before the first skin call so the skeleton includes them)
 const xb={}
 for(const [nm,par] of [['hemF','hips'],['hemB','hips'],['slvL','foreL'],['slvR','foreR']]){
  const b=new THREE.Bone();b.name=nm;R.j[par].add(b);R.j[nm]=b;R.bones.push(b);R.restPos.push(b.position.clone());xb[nm]=b}
 const BI=n=>R.bones.indexOf(R.j[n])
 // ---------- materials (hi: one per fabric; run/lo: merged into a few vertex-coloured slots) ----------
 const MK={}
 const mat=k=>{
  if(MK[k])return MK[k]
  let m=null
  if(hi){
   switch(k){
    case 'robe':m=S.mat('matte',{color:'#ffffff',vc:true,lod,repeat:[2,2]});break
    case 'silk':m=S.mat('silk',{color:'#ffffff',vc:true,lod,sheen:'#6a655c'});break
    case 'linen':m=S.mat('linen',{color:'#ffffff',vc:true,lod});break
    case 'skin':m=S.mat('skin',{color:P.skin,lod});break
    case 'hair':m=S.mat('hair',{color:P.hair,sheen:P.hairSh,lod});break
    case 'cards':m=S.mat('hair',{color:P.hair,sheen:P.hairSh,cards:true,lod});break
    case 'lac':m=S.mat('lacquer',{color:'#ffffff',vc:true,satin:true,side:'double',lod});break
    case 'metal':m=S.mat('metal',{color:'#ffffff',vc:true,finish:'hammered',lod});break
    case 'wet':m=S.mat('lacquer',{color:'#ffffff',vc:true,rough:.22,lod});break
    case 'jade':m=S.mat('jade',{color:P.jade,lod});break
    case 'leather':m=S.mat('leather',{color:'#ffffff',vc:true,lod});break
    case 'ribbon':m=S.mat('silk',{color:'#ffffff',vc:true,side:'double',lod,sheen:'#6a655c'});break
   }
  }else{
   const slot={robe:'cloth',silk:'cloth',linen:'cloth',leather:'cloth',lac:'hard',metal:'hard',wet:'hard',jade:'hard',cards:'hair'}[k]||k
   if(MK[slot])m=MK[slot]
   else{
    switch(slot){
     case 'cloth':m=S.mat('matte',{color:'#ffffff',vc:true,lod});break
     case 'skin':m=S.mat('skin',{color:P.skin,lod});break
     case 'hair':m=S.mat('hair',{color:P.hair,sheen:P.hairSh,lod});break
     case 'hard':m=S.mat('lacquer',{color:'#ffffff',vc:true,satin:true,lod});break
     case 'ribbon':m=S.mat('matte',{color:'#ffffff',vc:true,side:'double',lod});break
    }
    MK[slot]=m
   }
  }
  MK[k]=m;return m
 }
 // ---------- part collection ----------
 const parts=[],inkList=[] // inkList: geometries that get the (run/lo) ink shell
 const BM={}
 K.rest(R,()=>{R.root.updateMatrixWorld(true);for(const nm in R.j)BM[nm]=R.j[nm].matrixWorld.clone()})
 const take=(mesh,m)=>{mesh.parent&&mesh.parent.remove(mesh);parts.push({g:mesh.geometry,m:m||mesh.material});return mesh.geometry}
 const rigid=(g,m,bone,local,model)=>{ // geometry in bone space (or model space) -> model space + rigid skin to the bone
  if(local)g.applyMatrix4(local)
  if(!model)g.applyMatrix4(BM[bone])
  const n=g.attributes.position.count,si=new Float32Array(n*4),sw=new Float32Array(n*4),b=BI(bone)
  for(let i=0;i<n;i++){si[i*4]=b;sw[i*4]=1}
  g.setAttribute('skinIndex',new THREE.BufferAttribute(si,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(sw,4))
  if(!g.attributes.normal)g.computeVertexNormals()
  parts.push({g,m});return g
 }
 const TRS=(x,y,z,rx,ry,rz,s)=>{r3h5T.e.set(rx||0,ry||0,rz||0);r3h5T.q.setFromEuler(r3h5T.e);const sc=s==null?1:s
  return new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),r3h5T.q.clone(),new THREE.Vector3(sc,sc,sc))}
 const hipsY=K.restPos(R,'hips').y
 // ---------- body (smooth skinned limbs) ----------
 for(const s of ['L','R']){
  const a=K.limb(R,{chain:['arm'+s,'fore'+s,'hand'+s],r:[[0,2.35],[.45,1.95],[.55,1.85],[1,1.3]],material:mat('linen'),lod})
  r3h5Tint(a.geometry,P.inner);take(a)
  const l=K.limb(R,{chain:['thigh'+s,'shin'+s,'foot'+s],r:[[0,3.7],[.5,2.5],[.8,2.05],[1,1.9]],material:mat('linen'),lod})
  r3h5Tint(l.geometry,P.trous,P.boot,(i,Pp,UV)=>r3h5SS(.68,.72,UV.getY(i)));take(l)
  // cloth boots with pale soles
  const bt=K.roundBox(3.5,3.7,8.2,1.25,hi?3:1);r3h5Tint(bt,P.boot);rigid(bt,mat('linen'),'foot'+s,TRS(0,-1.35,1.75,-.04))
  const so=K.roundBox(3.8,.75,8.7,.32,hi?2:1);r3h5Tint(so,P.sole);rigid(so,mat('linen'),'foot'+s,TRS(0,-2.82,1.8))
 }
 {// wave 8: slim skinned kit neck (male r ~ .228 x head width); the old K.limb neck stays as the fallback
  const nk=K.neck?K.neck(R,{sex:'m',r:1.5,material:mat('skin'),lod}):K.limb(R,{chain:['chest','neck','head'],r:[[0,3.1],[.45,2.35],[.7,2.2],[1,2.05]],sz:.95,post:1.2,material:mat('skin'),lod,bones:['chest','neck','head']});take(nk)}
 // ---------- robe (lanshan): ivory, ankle length, crossed collar, broad black borders ----------
 const rb=K.robe(R,{material:mat('robe'),collar:mat('silk'),inner:mat('linen'),folds:hi?20:15,depth:.0065,shoulders:.95,flare:1.06,collarW:.036,lod})
 const Sh=rb.shape,hemY=(Sh.ank/H-.005)*H
 const iHF=BI('hemF'),iHB=BI('hemB')
 const hemW=(x,y,z,out)=>{ // lower robe also follows the two hem bones (trailing / flutter)
  const h=.8*Math.pow(r3h5SS(hipsY-3,hemY,y),1.15);if(h<=0)return 0
  const zn=Math.max(-1,Math.min(1,(z-Sh.zc(y))/(Sh.rz(y)||1))),f=(1+zn)/2
  out[0]=iHF;out[1]=h*f;out[2]=iHB;out[3]=h*(1-f);return 2}
 r3h5Tint(rb.body.geometry,P.robe);r3h5Reweight(rb.body.geometry,hemW);inkList.push(take(rb.body))
 if(rb.collar){r3h5Tint(rb.collar.geometry,P.border);take(rb.collar)}
 if(rb.inner){r3h5Tint(rb.inner.geometry,P.inner);take(rb.inner)}
 if(K.neck&&K.templeHair){// wave 8: snug inner-robe collar that closes the gap between the slim neck and the cross collar
  const nk=Sh.neck,np=K.restPos(R,'neck'),hp=K.restPos(R,'head'),nS=lo?10:hi?28:16,rows=[[-1.4,1.02,0],[-.4,1.0,0],[.5,.62,.55],[1.15,.0,1],[1.45,-.04,1]],pos=[],idx=[]
  for(const [dy,k,w] of rows){const y=nk+dy,cz=Sh.zc(nk)+(np.z+(hp.z-np.z)*.25-Sh.zc(nk))*w,rx=Sh.rx(nk)*k+1.72*(1-k),rz=Sh.rz(nk)*k+1.62*(1-k)
   for(let i=0;i<=nS;i++){const a=i/nS*Math.PI*2;pos.push(Math.sin(a)*rx,y,cz+Math.cos(a)*rz)}}
  for(let r=0;r<rows.length-1;r++)for(let i=0;i<nS;i++){const a=r*(nS+1)+i,b=a+nS+1;idx.push(a,a+1,b,a+1,b+1,b)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals()
  g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(pos.length/3*2),2))
  const m=R.skin(g,mat('linen'),{bones:['chest','neck'],power:4});r3h5Tint(m.geometry,P.inner);take(m)}
 const robeBones=['hips','spine','chest','neck','thighL','shinL','thighR','shinR']
 {// lining visible at the hem
  const ln=r3h5Lining(rb.body.geometry,.12,P.robeIn,i=>rb.body.geometry.attributes.position.getY(i)<hemY+12);parts.push({g:ln,m:mat('robe')})}
 const cw=.036*H,nrm=[0,0,0],pt=[0,0,0]
 {// hem border band
  const N=hi?120:lo?36:64,path=[],ns=[]
  for(let i=0;i<=N;i++){const a=-Math.PI+i/N*Math.PI*2;rb.surf(a,hemY+cw*.5,pt,nrm);path.push([pt[0]+nrm[0]*.14,pt[1],pt[2]+nrm[2]*.14]);ns.push(nrm.slice())}
  const g=K.band(path,ns,cw,cw*.12);r3h5Tint(g,P.border)
  const m=R.skin(g,mat('silk'),{bones:robeBones,power:3});r3h5Reweight(m.geometry,hemW);take(m)}
 {// front edge border: the outer lapel's vertical edge from the tie down to the hem band
  const ea=rb.edge(hemY+1)-.03,y0=Sh.tie,y1=hemY+cw*.9,N=hi?40:lo?10:20,path=[],ns=[]
  for(let i=0;i<=N;i++){const y=y0+(y1-y0)*i/N;rb.surf(ea,y,pt,nrm);path.push([pt[0]+nrm[0]*.15,pt[1],pt[2]+nrm[2]*.15]);ns.push(nrm.slice())}
  const g=K.band(path,ns,cw,cw*.14);r3h5Tint(g,P.border)
  const m=R.skin(g,mat('silk'),{bones:robeBones,power:3});r3h5Reweight(m.geometry,hemW);take(m)}
 // ---------- wide sleeves (guangxiu), cinnabar lining, black cuffs; the pouch swings on its own bone ----------
 for(const s of ['L','R']){
  const sl=K.sleeve(R,{side:s,material:mat('robe'),r0:.043,cuff:.06,drop:.125,lod}),g=sl.geometry,UV=g.attributes.uv
  r3h5Tint(g,P.robe)
  const ib=BI('slv'+s)
  {const Pp=g.attributes.position;let k=0
   const SI=g.attributes.skinIndex,SW=g.attributes.skinWeight
   const ax=K.restPos(R,'fore'+s)
   for(let i=0;i<Pp.count;i++){const h=.75*r3h5SS(.42,1,UV.getY(i))*r3h5SS(1,-3.5,Pp.getZ(i)-ax.z);if(h<=0)continue
    const I=[SI.getX(i),SI.getY(i),SI.getZ(i),SI.getW(i)],W=[SW.getX(i)*(1-h),SW.getY(i)*(1-h),SW.getZ(i)*(1-h),SW.getW(i)*(1-h)]
    let lo2=0;for(let q=1;q<4;q++)if(W[q]<W[lo2])lo2=q
    I[lo2]=ib;W[lo2]=h;const tot=W[0]+W[1]+W[2]+W[3]||1;SI.setXYZW(i,I[0],I[1],I[2],I[3]);SW.setXYZW(i,W[0]/tot,W[1]/tot,W[2]/tot,W[3]/tot);k++}}
  // lining: shadowed ivory inside the lower sleeve, cinnabar only as a thin edge at the mouth (a full cinnabar shell
  // showed through the wide cuff as a large coral panel, the brightest thing on the figure)
  const ln=r3h5Lining(g,.1,P.slvIn,i=>UV.getY(i)>.5,P.lining,(i,Pp,U)=>r3h5SS(.93,.975,U.getY(i)));parts.push({g:ln,m:mat('robe')})
  // cuff band (black, 2.2 wide) around the sleeve mouth
  const ring=[];for(let i=0;i<UV.count;i++)if(UV.getY(i)>.9999)ring.push(i)
  ring.sort((a,b)=>UV.getX(a)-UV.getX(b))
  if(ring.length>3){
   const Pp=g.attributes.position,Nn=g.attributes.normal,path=ring.map(i=>[Pp.getX(i)+Nn.getX(i)*.12,Pp.getY(i)+Nn.getY(i)*.12,Pp.getZ(i)+Nn.getZ(i)*.12]),ns=ring.map(i=>[Nn.getX(i),Nn.getY(i),Nn.getZ(i)])
   const el=K.restPos(R,'fore'+s),bands=[1,-1].map(sg=>K.band(path,ns,cw*.95,cw*.12,{shift:sg*cw*.45}))
   const cen=gg=>{gg.computeBoundingSphere();return gg.boundingSphere.center.distanceTo(el)}
   const pick=cen(bands[0])<cen(bands[1])?0:1;bands[1-pick].dispose()
   const cg=bands[pick];r3h5Tint(cg,P.border)
   // copy the sleeve's skinning: each band vertex takes the weights of its nearest ring vertex
   const n=cg.attributes.position.count,si=new Float32Array(n*4),sw=new Float32Array(n*4),SI=g.attributes.skinIndex,SW=g.attributes.skinWeight,cp=cg.attributes.position
   for(let v=0;v<n;v++){let best=0,bd=1e9;for(let r=0;r<ring.length;r++){const i=ring[r],dx=cp.getX(v)-Pp.getX(i),dy=cp.getY(v)-Pp.getY(i),dz=cp.getZ(v)-Pp.getZ(i),d=dx*dx+dy*dy+dz*dz;if(d<bd){bd=d;best=i}}
    for(let k=0;k<4;k++){si[v*4+k]=SI.array[best*4+k];sw[v*4+k]=SW.array[best*4+k]}}
   cg.setAttribute('skinIndex',new THREE.BufferAttribute(si,4));cg.setAttribute('skinWeight',new THREE.BufferAttribute(sw,4))
   parts.push({g:cg,m:mat('silk')})
  }
  inkList.push(take(sl))
 }
 // ---------- sash (dadai): wide black silk, front knot; the long ends are chains in the ribbon mesh ----------
 const ka=-.16,sashW=.062,sy0=hipsY+.07*H
 const sa=K.sash(R,{material:mat('silk'),knotMat:mat('silk'),w:sashW,tails:0,knotAng:ka,y:sy0,lod})
 r3h5Tint(sa.band.geometry,P.sash);take(sa.band)
 if(sa.knot){r3h5Tint(sa.knot.geometry,P.sash);take(sa.knot)}
 const RB=[] // ribbon chains: {C, col}
 const skirtCol={obj:R.j.hips,a:[0,-3,.4],b:[0,-30,1.4],r:7.2}
 const toLocal=(bone,x,y,z)=>K.rest(R,()=>{const v=new THREE.Vector3(x,y,z);R.j[bone].worldToLocal(v);return [v.x,v.y,v.z]})
 {const w=sashW*H,kp=[Math.sin(ka)*(Sh.rx(sy0)+.4),sy0,Sh.zc(sy0)+Math.cos(ka)*(Sh.rz(sy0)+.4)]
  for(let i=0;i<2;i++){const s=i?-1:1
   const pin=toLocal('hips',kp[0]+Math.cos(ka)*s*w*.22,kp[1]-w*.25,kp[2]+w*.22-Math.sin(ka)*s*w*.22)
   const C=R.cloth({anchor:'hips',rows:hi?9:lo?4:6,len:H*(i?.27:.31),width:H*(i?.03:.034),taper:.78,pins:[pin],dir:[0,-1,.05],
    material:false,side:[1,0,0],colliders:R.colliders.concat([skirtCol])})
   RB.push({C,col:P.sash})}}
 // ---------- white-jade seal on a cinnabar cord + inkstone pouch ----------
 const sealG=()=>{const b=K.roundBox(1.35,1.75,1.35,.28,hi?2:1);b.translate(0,-1.6,0);const k=new THREE.SphereGeometry(.5,hi?10:6,hi?8:5);k.translate(0,-.45,0);const g=K.merge([b,k],{dispose:true});r3h5Tint(g,P.jade);return g}
 {const a=.55,y=sy0-sashW*H*.5-.1;rb.surf(a,y,pt,nrm);const at=[pt[0]+nrm[0]*.9,y,pt[2]+nrm[2]*.9]
  if(hi){
   const seal=new THREE.Mesh(sealG(),mat('jade'));seal.castShadow=true;seal.userData.noInk=true
   const pd=K.pendant(R,{anchor:'hips',at:toLocal('hips',at[0],at[1],at[2]),len:.085,cordW:.32,cordMat:false,rows:4,obj:seal})
   RB.push({C:pd.cord,col:P.cord})
  }else{const g=sealG();g.translate(0,-5,0);rigid(g,mat('jade'),'hips',new THREE.Matrix4().makeTranslation(at[0],at[1],at[2]),true)
   const cd=new THREE.CylinderGeometry(.16,.16,5,4,1);cd.translate(0,-2.5,0);r3h5Tint(cd,P.cord);rigid(cd,mat('silk'),'hips',new THREE.Matrix4().makeTranslation(at[0],at[1],at[2]),true)}
 }
 {const a=-1.12,y=sy0-sashW*H*.5-2.3;rb.surf(a,y,pt,nrm)
  const pg=K.roundBox(2.5,3.1,1.25,.55,hi?2:1),fl=K.roundBox(2.6,1.2,1.4,.4,1);fl.translate(0,1.05,.12)
  const g=K.merge([pg,fl],{dispose:true});r3h5Tint(g,P.pouch)
  rigid(g,mat('leather'),'hips',TRS(pt[0]+nrm[0]*.9,y,pt[2]+nrm[2]*.9,0,a,0),true)}
 // ---------- scroll case on the back (left shoulder -> right hip) + strap ----------
 {const seg=hi?18:lo?7:10,L=11
  const g=K.lathe([[0,-L],[1.6,-L+.05],[1.82,-L+.5],[1.82,-L+1.5],[1.6,-L+1.9],[1.6,-L+2.05],[1.6,L-2.05],[1.6,L-1.9],[1.82,L-1.5],[1.82,L-.5],[1.6,L-.05],[0,L]],seg)
  r3h5Tint(g,P.scase,P.cap,(i,Pp)=>Math.abs(Pp.getY(i))>L-1.98)
  const top=new THREE.Vector3(7.2,55.2,-5.9),bot=new THREE.Vector3(-7.4,37.8,-6.7),dir=top.clone().sub(bot).normalize(),cen=top.clone().add(bot).multiplyScalar(.5)
  const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir)
  rigid(g,mat('lac'),'chest',new THREE.Matrix4().compose(cen,q,r3h5T.one),true)
  // strap: over the left shoulder, across the chest to the right hip
  const keys=[[2.5,50],[1.75,56.6],[1.1,57.2],[.55,54.5],[-.35,48.5],[-1.05,44.2]],path=[],ns=[]
  const crv=new THREE.CatmullRomCurve3(keys.map(k=>new THREE.Vector3(k[0],k[1],0)))
  const N=hi?36:lo?10:18
  for(let i=0;i<=N;i++){const v=crv.getPoint(i/N);rb.surf(v.x,v.y,pt,nrm);path.push([pt[0]+nrm[0]*.55,pt[1],pt[2]+nrm[2]*.55]);ns.push(nrm.slice())}
  const sg=K.band(path,ns,1.15,.32);r3h5Tint(sg,P.strap)
  take(R.skin(sg,mat('leather'),{bones:['spine','chest','neck'],power:3}),mat('leather'))}
 // ---------- hands ----------
 const hlod=hi?'hi':'lo',hR=K.hand({side:'R',pose:'grip',gripR:.62,lod:hlod}),gp=hR.userData.grip.p.slice()
 rigid(hR,mat('skin'),'handR')
 rigid(K.hand({side:'L',pose:'relaxed',lod:hlod}),mat('skin'),'handL')
 // ---------- the Judge's Brush (panguan bi), 38 long, along hand +Z, held 12 from the butt ----------
 const GS=16
 const brushM=new THREE.Matrix4().makeTranslation(gp[0],gp[1],gp[2]-GS).multiply(new THREE.Matrix4().makeRotationX(Math.PI/2))
 {const sg=hi?12:lo?5:8,iron=[],brass=[],wet=[]
  iron.push(K.lathe([[.5,.6],[.6,1.4],[.6,31.2],[.52,31.8]],sg))
  for(let y=5;y<31;y+=5){const r=new THREE.TorusGeometry(.64,.14,hi?6:4,sg);r.rotateX(Math.PI/2);r.translate(0,y,0);iron.push(r)}
  brass.push(K.lathe([[0,-.2],[.62,-.1],[.74,.35],[.62,1.1]],sg))
  {const ring=new THREE.TorusGeometry(.95,.17,hi?6:4,hi?14:8);ring.translate(0,-1.1,0);brass.push(ring)}
  brass.push(K.lathe([[.5,31.4],[.82,31.9],[.95,32.9],[.82,33.35]],sg))
  const hg=K.lathe([[.78,33.2],[1.08,33.8],[1.22,34.8],[1.05,36],[.62,37.1],[.16,37.85],[0,38]],hi?14:sg)
  const ig=K.merge(iron,{dispose:true});r3h5Tint(ig,P.iron,P.node,(i,Pp)=>{const x=Pp.getX(i),z=Pp.getZ(i);return Math.hypot(x,z)>.63?1:0})
  const bg=K.merge(brass,{dispose:true});r3h5Tint(bg,P.brass,P.ferrule,(i,Pp)=>Pp.getY(i)>30?1:0)
  r3h5Tint(hg,P.fur,P.tip,(i,Pp)=>r3h5SS(34.6,36.4,Pp.getY(i)))
  rigid(ig,mat('metal'),'handR',brushM);rigid(bg,mat('metal'),'handR',brushM);rigid(hg,mat('wet'),'handR',brushM)}
 const tip=new THREE.Object3D();tip.position.set(gp[0],gp[1],gp[2]-GS+38);R.j.handR.add(tip)
 {// cinnabar cord on the butt ring
  const C=R.cloth({anchor:'handR',rows:hi?5:3,len:6.5,width:.36,taper:1,pins:[[gp[0],gp[1],gp[2]-GS-2]],dir:[0,0,-1],material:false,colliders:[]})
  RB.push({C,col:P.cord})}
 // ---------- head, hair, crown ----------
 // wave 8 face (W8/FACES.md): lean scholar, alert almond eyes, straight brows, calm with a faint dry lift at one mouth
 // corner (own expression entry), painted square hairline + sideburns, kit temple hair and two short temple locks
 const v3=K.version>=3&&!!K.templeHair
 if(v3&&K.expressions&&!K.expressions.r3h5wry)K.expressions.r3h5wry={browIn:.01,browUp:.005,eye:.97,smile:.04,mw:.98,asym:.045,open:0}
 const HK=K.headKit(Object.assign({set:S,lod,sex:'m',age:.3,build:.36,skin:P.skin,iris:P.iris,brow:P.brow,stubble:.1,browThick:.8,
  eyeGlow:P.eyeGlow||undefined,seed:55,eyes:hi?'mesh':'paint'},v3?{eye:'almond',browStyle:'straight',browThick:.95,expr:'r3h5wry',lip:dark?'#9a6a62':'#b77d6c',lipA:.7,
  makeup:dark?'smoke':'none',hair:P.hair,hairline:'square',sideburns:.6,fringe:'none'}:{}))
 const HY=v3?-1.3:-.6,HP=HK.anchors.P,HU=HK.anchors,hl=new THREE.Matrix4().makeTranslation(0,HY,.3),ky=HP.h*.965
 {const cap=v3?K.merge([K.hairCap(HK.geo,{lod}),K.templeHair(HK.geo,{n:1,lod,w:.8})].concat(lo?[]:[K.sideLocks(HK.geo,{lod,len:1.6,w:.5,curl:.15,a:1.2})]),{dispose:true})
   :K.hairCap(HK.geo,{lod,line:a=>{const aa=Math.abs(a);return .8-.025*r3h5SS(.12,.55,aa)+.012*Math.exp(-a*a/.01)-.17*r3h5SS(.8,1.35,aa)+.06*Math.exp(-(aa-1.62)*(aa-1.62)/.02)-.14*r3h5SS(1.7,2.6,aa)}});r3h5Tint(cap,P.hair);rigid(cap,mat('hair'),'head',hl)
  const kn=K.topknot({r:1.3,h:2.5,segs:hi?20:10});rigid(kn,mat('hair'),'head',hl.clone().multiply(TRS(0,ky,-.75,-.22)))
  const cr=K.crown({r:1.5,h:1.95,segs:hi?24:12});r3h5Tint(cr,P.crown);rigid(cr,mat('lac'),'head',hl.clone().multiply(TRS(0,ky,-.75,-.22)))
  const pin=K.hairpin({len:6.4,r:.15,head:'bead',segs:hi?8:5});r3h5Tint(pin,P.jade);rigid(pin,mat('jade'),'head',hl.clone().multiply(TRS(0,ky+1.2,-1.0,-.22)))
  // temple locks
  if(!v3){const roots=[],p=[0,0,0],n=[0,0,0]   // wave 8: the kit temple hair + side locks replace these long strands
   for(const s of [1,-1])for(let k=0;k<(hi?3:1);k++){HU.surf(s*(1.2+k*.07),.66-k*.02,p,n);roots.push({p:[p[0]+n[0]*.2,p[1],p[2]+n[2]*.2],d:[n[0]*.15,-1,.12],len:6.5-k*.8,w:hi?.5:.8})}
   const st=K.strands({roots,center:[0,HP.h*.5,0],segs:hi?5:3,gravity:.1,taper:.35});rigid(st,mat('cards'),'head',hl)}
  for(const m of HK.group.children)if(m!==HK.blinkMesh)rigid(m.geometry,m.material,'head',hl)}   // (the painted blink lid is not baked: it would close the eyes)
 {// two black gauze ribbon tails from the back of the crown
  for(const s of [1,-1]){const pin=[s*.55,HY+ky+.45,.3-.75-1.5*1.15]
   const C=R.cloth({anchor:'head',rows:hi?5:lo?3:4,len:14,width:hi?1.05:1.3,taper:.9,pins:[pin],dir:[s*.08,-1,-.3],material:false,side:[1,0,0],
    colliders:[{obj:R.j.head,a:[0,4,0],r:5.2},{obj:R.j.chest,a:[0,3,-2.5],r:8.4}]})
   RB.push({C,col:P.ribbon})}}
 // ---------- merge: one SkinnedMesh per material ----------
 const groups=new Map()
 for(const p of parts){let L=groups.get(p.m);if(!L)groups.set(p.m,L=[]);L.push(p.g)}
 const meshes=[],inkGeo=!hi&&inkList.length?K.merge(inkList):null
 K.rest(R,()=>{
  for(const [m,L] of groups){
   const g=K.merge(L,{dispose:true}),sm=new THREE.SkinnedMesh(g,m)
   R.root.add(sm);sm.updateMatrixWorld(true);sm.bind(R.skeleton,sm.matrixWorld);sm.frustumCulled=false;sm.castShadow=!lo;sm.receiveShadow=false
   meshes.push(sm)}
 })
 if(inkGeo){const cm=meshes.find(m=>m.material===mat('robe')) // thin ink shell on the robe + sleeves only (silhouette read in-run)
  const sh=new THREE.SkinnedMesh(inkGeo,S.ink(dark?'#140c0c':'#2a2420',lo?.45:.35));sh.bind(R.skeleton,cm?cm.bindMatrix:new THREE.Matrix4())
  sh.userData.r3rInk=true;sh.userData.noGhost=true;sh.frustumCulled=false;sh.castShadow=false;R.root.add(sh)}
 // ---------- ribbon mesh (all chains, written every frame) ----------
 let nv=0;for(const r of RB){r.off=nv;nv+=(r.C.rows+1)*2}
 const rGeo=new THREE.BufferGeometry(),rP=new Float32Array(nv*3),rN=new Float32Array(nv*3),rU=new Float32Array(nv*2),rC=new Float32Array(nv*3),rI=[]
 for(const r of RB){const rows=r.C.rows,c=r3h5T.c1.set(r.col)
  for(let k=0;k<=rows;k++){const v=r.off+k*2;rU[v*2]=0;rU[v*2+1]=1-k/rows;rU[v*2+2]=1;rU[v*2+3]=1-k/rows
   for(let j=0;j<2;j++){rC[(v+j)*3]=c.r;rC[(v+j)*3+1]=c.g;rC[(v+j)*3+2]=c.b}
   if(k<rows)rI.push(v,v+2,v+1,v+1,v+2,v+3)}}
 rGeo.setAttribute('position',new THREE.BufferAttribute(rP,3).setUsage(THREE.DynamicDrawUsage))
 rGeo.setAttribute('normal',new THREE.BufferAttribute(rN,3).setUsage(THREE.DynamicDrawUsage))
 rGeo.setAttribute('uv',new THREE.BufferAttribute(rU,2));rGeo.setAttribute('color',new THREE.BufferAttribute(rC,3));rGeo.setIndex(rI)
 const ribbon=new THREE.Mesh(rGeo,mat('ribbon'));ribbon.frustumCulled=false;ribbon.castShadow=false
 ribbon.userData.noGhost=true;ribbon.userData.noInk=true;R.root.add(ribbon)
 const RT=r3h5T
 function writeRibbons(){
  const inv=RT.inv.copy(R.root.matrixWorld).invert()
  for(let q=0;q<RB.length;q++){const r=RB[q],C=r.C,Pc=C.pos,rows=C.rows
   RT.s.copy(C.side).transformDirection(C.anchor.matrixWorld)
   for(let k=0;k<=rows;k++){
    const i3=k*3,j=k<rows?k+1:k,kk=k<rows?k:k-1
    RT.d.set(Pc[j*3]-Pc[kk*3],Pc[j*3+1]-Pc[kk*3+1],Pc[j*3+2]-Pc[kk*3+2]).normalize()
    RT.c.copy(RT.s).addScaledVector(RT.d,-RT.s.dot(RT.d));if(RT.c.lengthSq()<1e-8)RT.c.set(1,0,0);RT.c.normalize()
    const w=C.width*.5*(1-(1-C.taper)*k/rows)
    RT.n.crossVectors(RT.d,RT.c).normalize().transformDirection(inv)
    RT.a.set(Pc[i3]-RT.c.x*w,Pc[i3+1]-RT.c.y*w,Pc[i3+2]-RT.c.z*w).applyMatrix4(inv)
    RT.b.set(Pc[i3]+RT.c.x*w,Pc[i3+1]+RT.c.y*w,Pc[i3+2]+RT.c.z*w).applyMatrix4(inv)
    const o=(r.off+k*2)*3
    rP[o]=RT.a.x;rP[o+1]=RT.a.y;rP[o+2]=RT.a.z;rP[o+3]=RT.b.x;rP[o+4]=RT.b.y;rP[o+5]=RT.b.z
    rN[o]=rN[o+3]=RT.n.x;rN[o+1]=rN[o+4]=RT.n.y;rN[o+2]=rN[o+5]=RT.n.z
   }
  }
  rGeo.attributes.position.needsUpdate=true;rGeo.attributes.normal.needsUpdate=true
 }
 // ---------- animation ----------
 const NJ=K.joints.length,JI={};K.joints.forEach((n,i)=>{JI[n]=i})
 const TG=new Float32Array(NJ*3),CU=new Float32Array(NJ*3),TS=new Float32Array(NJ*3),HT=new Float32Array(3),HC=new Float32Array(3),HS=new Float32Array(3)
 const hipsRest=R.restPos[0].clone()
 let A=TG
 const set=(n,x,y,z)=>{const i=JI[n]*3;A[i]=x;A[i+1]=y;A[i+2]=z}
 const add=(n,x,y,z)=>{const i=JI[n]*3;A[i]+=x;A[i+1]+=y;A[i+2]+=z}
 const st={mode:'',mT:0,run:0,dash:0,phase:0,sk:0,sd:.3,hurt:0,lastF:0,posed:false,
  sp:new Float32Array(8),sv:new Float32Array(8),stg:new Float32Array(8),sinit:false,fx0:0,fx1:0}
 let t0=0
 const legsKeep=[JI.thighL,JI.shinL,JI.footL,JI.thighR,JI.shinR,JI.footR,JI.hips]
 // idle hold: brush upright before the chest, left hand at the sash
 function holdArms(br){
  set('armR',-.22,.3,.62);set('foreR',-1.3,.1,0);set('handR',.12,0,-1.05)
  set('armL',-.12,0,-.06);set('foreL',-1.25,.35,0);set('handL',.15,0,.1)
 }
 function base(mode,t,mT){
  A=TG;A.fill(0);HT[0]=HT[1]=HT[2]=0
  const br=Math.sin(t*Math.PI*.5)
  if(mode==='run'){
   const ph=st.phase,s=Math.sin(ph),c=Math.cos(ph)
   set('thighL',-.8*s-.16,0,.03);set('thighR',.8*s-.16,0,-.03)
   set('shinL',.24+1.12*Math.max(0,c),0,0);set('shinR',.24+1.12*Math.max(0,-c),0,0)
   set('footL',-.22*s,0,0);set('footR',.22*s,0,0)
   set('hips',0,.13*s,0);set('spine',.28,0,0);set('chest',.04,-.14*s,0);set('neck',-.15,.05*s,0);set('head',-.1,-.04*s,0)
   HT[1]=-1+1.4*Math.abs(s);HT[2]=.6
   set('armR',.36,0,-.16);set('foreR',-.3,0,0);set('handR',1.4,0,0)          // brush trails low, tip skimming the ground
   set('armL',.4*s+.25,0,.26);set('foreL',-.55,0,0);set('handL',.15,0,0)
  }else if(mode==='dash'){ // one calligraphic line: low lunge, brush sweeping out ahead, sleeve streaming behind
   set('spine',.5,0,0);set('chest',.1,-.32,0);set('neck',-.3,.2,0);set('head',-.22,.1,0)
   set('thighL',-1.0,0,.06);set('shinL',.62,0,0);set('footL',.1,0,0);set('thighR',.82,0,-.05);set('shinR',.9,0,0);set('footR',.45,0,0)
   HT[1]=-4.6;HT[2]=2.4
   set('armR',-1.25,-.35,-.62);set('foreR',-.12,0,0);set('handR',.55,0,0)
   set('armL',1.0,0,.5);set('foreL',-.2,0,0);set('handL',.3,0,0)
  }else if(mode==='attack'){
   standLegs(br);holdArms(br);flick(TG,(mT%.62)/.62,true)
  }else if(mode==='victory'){
   standLegs(br)
   const k1=r3h5SS(0,.3,mT),k2=r3h5SS(.3,1.05,mT),k3=r3h5SS(1.1,1.45,mT)*(1-r3h5SS(1.75,2.1,mT)),k4=r3h5SS(1.9,2.5,mT)
   // raise, write one long stroke in the air (left to right), seal-stamp with the left palm, then compose
   const wr=k1*(1-k4)
   set('armR',(-1.65+.2*k2)*wr+.02*k4,(.55-1.1*k2)*wr,-.35*wr-.08*k4)
   set('foreR',(-.55-.25*Math.sin(k2*Math.PI))*wr-.95*k4,0,0);set('handR',(-.15+.55*k2)*wr-.62*k4,0,0)
   set('chest',0,(.3-.6*k2)*wr,0);set('spine',.04+.06*k3,0,0)
   set('armL',-.12-1.23*k3,0,-.06-.09*k3);set('foreL',-1.25+.9*k3,.35*(1-k3),0);set('handL',.15-.85*k3,0,.1)
   set('head',-.08*k4+.1*k3,-.15*(k1-k2)*(1-k4),0);set('neck',-.03,0,0)
  }else if(mode==='defeat'){
   const k=r3h5SS(0,.7,mT)
   set('thighL',-1.45*k,0,.12*k);set('shinL',1.5*k,0,0);set('footL',-.05*k,0,0)
   set('thighR',-.18*k,0,-.1*k);set('shinR',1.75*k,0,0);set('footR',.6*k,0,0)
   HT[1]=-16.6*k;HT[2]=-.8*k
   set('spine',.42*k,0,0);set('chest',.18*k,0,0);set('neck',.22*k,0,0);set('head',.35*k,0,0)
   set('armR',-.62*k,0,-.18*k);set('foreR',-.3*k,0,0);set('handR',.35*k,0,0)
   set('armL',-.78*k,0,-.32*k);set('foreL',-.82*k,0,0);set('handL',.2*k,0,0)
  }else{ // idle: stillness; weight on the back foot, brush upright, breathing carries the life
   standLegs(br);holdArms(br)
   set('spine',.012,0,0);set('chest',-.025+.018*br,0,0);set('neck',-.02,0,0);set('head',.035-.012*br,.07*Math.sin(t*.23),.02*Math.sin(t*.17))
   add('armR',.012*br,0,0);add('armL',0,0,.01*br)
   HT[1]+=.12*br
  }
 }
 function standLegs(br){
  set('hips',0,.08+.02*Math.sin(t0*.4),.015)
  set('thighL',-.1,0,.07);set('shinL',.08,0,0);set('footL',.02,-.1,0)
  set('thighR',.1,-.15,-.06);set('shinR',.14,0,0);set('footR',-.12,.1,0)
  HT[0]=.35;HT[1]=-.35
 }
 // crisp wrist flick: cock the brush back, snap it forward-down, sleeve swirls (k 0..1); blend over the arms/torso
 const L=(n,x,y,z,k2)=>{const D=A,i=JI[n]*3;D[i]+=(x-D[i])*k2;D[i+1]+=(y-D[i+1])*k2;D[i+2]+=(z-D[i+2])*k2} // lerp a joint toward x,y,z (no allocation)
 function flick(D,k,full){
  const was=A;A=D
  const w=r3h5SS(0,.28,k)*(1-r3h5SS(.28,.4,k)),f=r3h5SS(.28,.4,k)*(1-r3h5SS(.62,1,k))
  const hold=1-Math.max(w,f)
  if(!full){D.fill(0);standLegs(0);holdArms(0)}
  L('armR',-1.5,.3,-.45,w);L('foreR',-1.2,0,0,w);L('handR',-.55,0,0,w)
  L('armR',-1.38,.12,-.12,f);L('foreR',-.2,0,0,f);L('handR',.95,0,0,f)
  L('chest',0,.32,0,w);L('chest',.06,-.38,0,f);L('spine',.1,0,0,f)
  L('armL',.3,0,.42,f+w*.5);L('foreL',-.6,0,0,f+w*.5)
  A=was
  return hold
 }
 function pose(t,mode,dt){
  dt=Math.max(0,Math.min(.1,+dt||0));if(!(t>=0||t<0))t=0
  t0=t;mode=mode||'idle'
  if(mode==='showcase'){const ph=t%9;mode='idle';if(ph>6.4&&ph<6.5&&st.sk<=0){st.sd=.62;st.sk=.62}}
  if(mode!==st.mode){st.mode=mode;st.mT=0}else st.mT+=dt
  const runOn=mode==='run'||mode==='dash'
  st.run+=((mode==='run'?1:0)-st.run)*(1-Math.exp(-8*dt));st.dash+=((mode==='dash'?1:0)-st.dash)*(1-Math.exp(-(mode==='dash'?18:6)*dt))
  st.phase+=dt*Math.PI*2*2.55*(mode==='run'?1:0)
  if(st.sk>0)st.sk=Math.max(0,st.sk-dt)
  if(st.hurt>0)st.hurt=Math.max(0,st.hurt-dt)
  base(mode,t,st.mT)
  // one strike over the current pose (in-run flick); legs keep running
  let a=0
  if(st.sk>0&&mode!=='dash'&&mode!=='victory'&&mode!=='defeat'&&mode!=='attack'){
   const k=1-st.sk/st.sd;a=k<.12?k/.12:k>.8?(1-k)/.2:1
   TS.set(TG);flick(TS,k,true)
   for(let i=0;i<NJ;i++){if(runOn&&legsKeep.indexOf(i)>=0)continue;const o=i*3;TG[o]+=(TS[o]-TG[o])*a;TG[o+1]+=(TS[o+1]-TG[o+1])*a;TG[o+2]+=(TS[o+2]-TG[o+2])*a}
  }
  // hurt: a short recoil (head back, shoulders flinch), then composure
  if(st.hurt>0){const h=Math.sin(Math.min(1,st.hurt/.32)*Math.PI)*.9;A=TG
   add('spine',-.12*h,0,0);add('chest',-.1*h,.12*h,0);add('head',-.22*h,-.15*h,0);add('armL',-.2*h,0,.25*h);add('armR',0,0,-.15*h)}
  const rate=a>0||mode==='attack'?26:mode==='dash'?20:mode==='defeat'?6:mode==='victory'?9:11
  const kk=!st.posed?1:dt>0?1-Math.exp(-dt*rate):0
  st.posed=true
  const prevFR=CU[JI.foreR*3],prevFL=CU[JI.foreL*3],prevAR=CU[JI.armR*3],prevAL=CU[JI.armL*3]
  for(let i=0;i<CU.length;i++)CU[i]+=(TG[i]-CU[i])*kk
  for(let i=0;i<3;i++)HC[i]+=(HT[i]-HC[i])*kk
  for(let i=0;i<NJ;i++)R.bones[i].rotation.set(CU[i*3],CU[i*3+1],CU[i*3+2])
  R.j.hips.position.set(hipsRest.x+HC[0],hipsRest.y+HC[1],hipsRest.z+HC[2])
  // secondary motion: hem (front/back) and sleeve pouches on damped springs
  const fl=Math.sin(t*9.5)*.05*(st.run+st.dash),breeze=.025*Math.sin(t*1.3)+.015*Math.sin(t*2.9)
  const tg=st.stg,ds=mode==='defeat'?r3h5SS(0,.8,st.mT):0
  tg[0]=.16*st.run+.38*st.dash+fl+breeze-.25*ds        // hemF x (+ = trails back)
  tg[1]=.22*st.run+.62*st.dash-fl+breeze*1.2+.5*ds     // hemB x
  tg[2]=.05*Math.cos(st.phase)*st.run+.02*Math.sin(t*.9)  // hemF z sway
  tg[3]=-.05*Math.cos(st.phase)*st.run+.02*Math.sin(t*.9+1)
  const iv=dt>0?1/dt:0,vR=(CU[JI.foreR*3]-prevFR+CU[JI.armR*3]-prevAR)*iv,vL=(CU[JI.foreL*3]-prevFL+CU[JI.armL*3]-prevAL)*iv
  tg[4]=Math.max(-.6,Math.min(.6,vR*.06))+.25*st.run+.5*st.dash+breeze   // sleeve pouch lag
  tg[5]=Math.max(-.6,Math.min(.6,vL*.06))+.25*st.run+.5*st.dash+breeze
  tg[6]=.06*Math.sin(st.phase)*st.run;tg[7]=-.06*Math.sin(st.phase)*st.run
  const sp=st.sp,sv=st.sv
  if(!st.sinit){for(let i=0;i<8;i++){sp[i]=tg[i];sv[i]=0}st.sinit=true}
  else if(dt>0){const n=Math.max(1,Math.ceil(dt/.017)),h=dt/n
   for(let s=0;s<n;s++)for(let i=0;i<8;i++){const K2=i<4?70:110,D=i<4?9:11;sv[i]+=((tg[i]-sp[i])*K2-sv[i]*D)*h;sp[i]+=sv[i]*h}}
  xb.hemF.rotation.set(sp[0],0,sp[2]);xb.hemB.rotation.set(sp[1],0,sp[3])
  xb.slvR.rotation.set(sp[4],0,sp[6]);xb.slvL.rotation.set(sp[5],0,sp[7])
  root.updateWorldMatrix(true,false)
  R.update(dt)
  if(dt>0||!st.rinit){writeRibbons();st.rinit=true}
 }
 function fx(flash,shimmer){
  const f=Math.max(0,Math.min(1,flash||0))
  if(f>.4&&st.lastF<=.4&&!st.hurt)st.hurt=.32
  st.lastF=f
  S.flash(f*(dark?.45:.7),dark?'#ffffff':'#ff5a4a')
  const sh=Math.max(0,Math.min(1,shimmer||0))
  S.u.rimS.value=(dark?.85:hi?.2:.32)+sh*1.1
 }
 let gone=false
 function dispose(){if(gone)return;gone=true;K.free(root,S,R)}
 const ud=root.userData
 ud.pose=pose;ud.poseSelf=pose
 ud.mode=hi&&!opts.game&&!dark?'showcase':'idle'
 ud.update=(dt,t)=>pose(t,ud.mode||'idle',dt)
 ud.fx=fx
 ud.fade=a=>S.fade(Math.max(0,Math.min(1,a==null?1:a)))
 ud.dispose=dispose
 ud.strike=dur=>{st.sd=Math.max(.18,Math.min(.62,dur||.35));st.sk=st.sd}
 ud.makeGhost=()=>K.makeGhost(root,{color:P.ghost,opacity:.45})
 ud.syncGhost=gh=>K.syncGhost(gh)
 ud.hand=R.j.handR;ud.tip=tip;ud.rig=R;ud.lod=lod
 root.flash=f=>fx(f,0);root.fade=ud.fade;root.dispose=dispose
 pose(0,'idle',0)
 return root
}

// Registration gate: flipped on once the model beat the fallback in the lobby close-up and in-run.
const r3h5Ready=true
if(r3h5Ready&&typeof r3Art==='object'&&r3Art&&window.THREE)r3Art.heroes[5]=r3h5Build
