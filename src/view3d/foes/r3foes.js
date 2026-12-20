// r3foes.js: every ordinary foe (not bosses/rivals) as instanced 3D figures (wave 6 crowd upgrade).
// One merged vertex-coloured geometry per kind and LOD. Limbs are "shader-skinned": every vertex carries a pivot +
// bone code (aPiv) and a knee/elbow pivot (aKnee); per-instance attributes (aSwing, aBend, aMisc) swing legs/arms,
// bend knees/elbows, flutter pennants/tails/manes, pull the archer's string and show/hide elite-only or variant
// parts. So a kind is ONE draw (+ its ink shell + its shadow) for all its instances. Two LODs per kind: 'hi' (~0.6-1.6k
// tris) and 'lo' (cheaper segments, no small chips); medium/low quality and far/off-screen foes use 'lo'.
// Local model frame: +x forward, +y up, +z = the figure's right. Feet at y=0.
// Bone code = bone | 8*lower | 16*vis. bone: 0 rigid, 1 legL/foreL, 2 legR/foreR, 3 armL/hindL, 4 armR/hindR,
// 5 flutter (offset grows with distance from pivot), 6 draw (moves -x by aMisc.w). lower: bend about aKnee first.
// vis: 0 always, 1 elite only, 2 non-elite only, 3 variant A only, 4 variant B only (hidden = collapsed to the pivot).

const r3fCap=300
const r3fKinds=['bandit','scout','guard','archer','rider','warden','thief']
const r3fC={ink:'#101c21',robe:'#662d29',light:'#aa5140',skin:'#d5aa7c',skinD:'#8a5a3a',straw:'#a98457',dark:'#2b2428',boot:'#1c1518',
 steel:'#7b8795',steelD:'#56657a',gold:'#e0b24e',egold:'#e7cd89',blade:'#f3ecd0',spine:'#6a6a66',red:'#af3224',leather:'#7a5a3a',hair:'#1a1416',
 bronze:'#9a6a34',jade:'#81ffe1',epur:'#4a2452',epurL:'#8a4a9a'}
const r3fV=new THREE.Vector3(),r3fV2=new THREE.Vector3(),r3fQ=new THREE.Quaternion(),r3fQ2=new THREE.Quaternion(),
 r3fE=new THREE.Euler(),r3fEb=new THREE.Euler(),r3fS=new THREE.Vector3(),r3fMb=new THREE.Matrix4(),r3fMo=new THREE.Matrix4(),
 r3fMp=new THREE.Matrix4(),r3fUp=new THREE.Vector3(0,1,0),r3fCol=new THREE.Color()
let r3fK={},r3fSlots=new Map(),r3fPool=[],r3fFrame=0,r3fGroup=null,r3fCorpses=[],r3fCI=0
let r3fAura=null,r3fBlob=null,r3fStars=null,r3fSplat=null,r3fDust=null,r3fInited=false,r3fLo=false,r3fVar='n'
// live slots (array mirror of r3fSlots, so frame() walks them without allocating), the effect meshes, last frame's inputs
const r3fActive=[],r3fFx=[],r3fLast={t:-1,cx:0,cy:0,q:'',nf:-1}
const r3fUni={uTime:{value:0},uRim:{value:new THREE.Color('#ffd8b0')},uInk:{value:.8},uTint:{value:new THREE.Color(1,1,1)}}
// Per-stage rim light (colour, strength) and body tint multiplier. Stage 1 gets a cool pale rim so the foes separate
// from the red-orange ground. Later stages: art.foes {rim, rimK, tint} over the base stage's (stage contract, SPEC3D Wave 7).
const r3fStageLook=[{rim:'#ffd8b0',rimK:1,tint:'#ffffff'},{rim:'#cfe8ff',rimK:1.2,tint:'#ffffff'},{rim:'#c9d6ff',rimK:1,tint:'#ffffff'}]
// Crowd LOD: with more than r3fCrowdN live foes only the r3fCrowdHi nearest (plus elites) get the 'hi' mesh.
const r3fCrowdN=60,r3fCrowdHi=30,r3fDist=new Float32Array(2048)
// Squared distance of the keep-th nearest ordinary foe to (px,py) (Infinity when there are not more than keep): quickselect.
function r3fNearCut(px,py,keep){
 const a=r3fDist
 let n=0
 for(let i=0;i<foes.length&&n<a.length;i++){
  const e=foes[i]
  if(e.boss||e.elite||e.dead||e.kind==='rival')continue
  const dx=e.x-px,dy=e.y-py;a[n++]=dx*dx+dy*dy
 }
 if(n<=keep)return Infinity
 const k=keep-1
 let lo=0,hi=n-1
 while(lo<hi){
  const pv=a[(lo+hi)>>1];let i=lo,j=hi
  while(i<=j){while(a[i]<pv)i++;while(a[j]>pv)j--;if(i<=j){const t=a[i];a[i]=a[j];a[j]=t;i++;j--}}
  if(k<=j)hi=j;else if(k>=i)lo=i;else break
 }
 return a[k]
}
const r3fCons={}

// ---------- geometry building ----------
// elite palette swap for robe colours (any part may also pass [normal, elite] explicitly)
const r3fEl={'#662d29':'#4a2452','#a5622e':'#4a2452','#27503a':'#4a2452','#3c4a5c':'#4a2452','#1f3a34':'#4a2452','#8a3a30':'#4a2452','#7a2a2a':'#4a2452','#8a2f28':'#4a2452',
 '#aa5140':'#8a4a9a','#e09a4a':'#8a4a9a','#4f8a5e':'#8a4a9a','#4a7a5a':'#8a4a9a','#96773f':'#6b3a66','#af3224':'#a55ab0','#d9482f':'#a55ab0',
 '#5a4630':'#4a2452','#6f84a0':'#8a4a9a','#4e2420':'#3a1a40','#c08a5a':'#e7cd89','#8a2b22':'#5a2a62','#3f6048':'#3a1a40','#7a4a24':'#3a1a40','#c99a5a':'#e7cd89'}
function r3fBuf(){return {p:[],n:[],c:[],c2:[],a:[],k:[],i:[],code:0,px:0,py:0,pz:0,kx:0,ky:0,pre:null}}
// bone state for the following parts (pivot + knee pivot in model space; transformed by the current pre-matrix)
function r3fBone(b,code,px,py,pz,kx,ky){
 b.code=code||0
 r3fV.set(px||0,py||0,pz||0);if(b.pre)r3fV.applyMatrix4(b.pre)
 b.px=r3fV.x;b.py=r3fV.y;b.pz=r3fV.z
 r3fV.set(kx||0,ky||0,pz||0);if(b.pre)r3fV.applyMatrix4(b.pre)
 b.kx=r3fV.x;b.ky=r3fV.y
}
function r3fAdd(b,geo,col,x,y,z,rx,ry,rz,sx,sy,sz){
 const vis=b.code>>4
 if((r3fVar==='n'&&vis===1)||(r3fVar==='e'&&vis===2)){geo.dispose();return}
 r3fV.set(x||0,y||0,z||0);r3fS.set(sx??1,sy??1,sz??1)
 r3fQ.setFromEuler(r3fEb.set(rx||0,ry||0,rz||0,'XYZ'))
 const m=r3fMo.compose(r3fV,r3fQ,r3fS)
 if(b.pre)m.premultiply(b.pre)
 const g=geo
 g.applyMatrix4(m)
 const base=b.p.length/3
 if(g.index){const ix=g.index.array;for(let i=0;i<ix.length;i++)b.i.push(base+ix[i])}
 else{const nv=g.attributes.position.count;for(let i=0;i<nv;i++)b.i.push(base+i)}
 const arr=Array.isArray(col),c0=arr?col[0]:col,c1=arr?col[1]:(r3fEl[String(col).toLowerCase()]||col),k=arr&&col[2]||1
 const pa=g.attributes.position.array,na=g.attributes.normal.array
 for(let i=0;i<pa.length;i++){b.p.push(pa[i]);b.n.push(na[i])}
 r3fCol.set(c0)
 const r=r3fCol.r*k,gg=r3fCol.g*k,bb=r3fCol.b*k
 r3fCol.set(c1)
 const r2=r3fCol.r*k,g2=r3fCol.g*k,b2=r3fCol.b*k
 for(let i=0;i<pa.length;i+=3){b.c.push(r,gg,bb);b.c2.push(r2,g2,b2);b.a.push(b.px,b.py,b.pz,b.code);b.k.push(b.kx,b.ky)}
 g.dispose()
}
const r3fSg=n=>r3fLo?Math.max(3,Math.round(n*.6)):n
const r3fBox=(b,col,w,h,d,x,y,z,rx,ry,rz)=>r3fAdd(b,new THREE.BoxGeometry(w,h,d),col,x,y,z,rx,ry,rz)
const r3fCyl=(b,col,rt,rb,h,x,y,z,rx,ry,rz,seg,open)=>r3fAdd(b,new THREE.CylinderGeometry(rt,rb,h,r3fSg(seg||7),1,!!open),col,x,y,z,rx,ry,rz)
const r3fCone=(b,col,r,h,x,y,z,rx,ry,rz,seg,sx,sz)=>r3fAdd(b,new THREE.ConeGeometry(r,h,r3fSg(seg||8)),col,x,y,z,rx,ry,rz,sx,1,sz)
const r3fSph=(b,col,r,x,y,z,sx,sy,sz,ws,hs)=>r3fAdd(b,new THREE.SphereGeometry(r,r3fSg(ws||8),Math.max(3,r3fSg(hs||6))),col,x,y,z,0,0,0,sx,sy,sz)
function r3fLathe(b,col,pr,seg,x,y,z,sx,sz,phi0,phiL,rx,ry,rz){
 const pts=[];for(const q of pr)pts.push(new THREE.Vector2(q[0],q[1]))
 r3fAdd(b,new THREE.LatheGeometry(pts,r3fSg(seg),phi0||0,phiL||Math.PI*2),col,x,y,z,rx,ry,rz,sx??1,1,sz??1)
}
// tapered limb from p1 (r0) through a belly (rb at 40%) to p2 (r1), rounded closed ends; flat scales the local z
function r3fSeg(b,col,x1,y1,z1,x2,y2,z2,r0,rb,r1,seg,flat,cap){
 r3fV2.set(x2-x1,y2-y1,z2-z1);const L=r3fV2.length()||1e-3;r3fV2.multiplyScalar(1/L)
 r3fQ2.setFromUnitVectors(r3fUp,r3fV2);r3fEb.setFromQuaternion(r3fQ2,'XYZ')
 const ex=r3fEb.x,ey=r3fEb.y,ez=r3fEb.z
 const c=cap??3,pr=[]
 if(c&1)pr.push([0,-r0*.35])
 pr.push([r0,0]);if(!r3fLo&&Math.abs(rb-(r0+r1)/2)>.05)pr.push([rb,L*.4]);pr.push([r1,L])
 if(c&2)pr.push([0,L+r1*.35])
 r3fLathe(b,col,pr,seg||6,x1,y1,z1,1,flat||1,0,0,ex,ey,ez)
}
// open shell (skirt panel / vest / hat band) with a lining of another colour on the inside
function r3fShell(b,col,lin,pr,seg,x,y,z,sx,sz,phi0,phiL){
 r3fLathe(b,col,pr,seg,x,y,z,sx,sz,phi0,phiL)
 if(!lin||r3fLo)return
 const ip=[];for(let i=pr.length-1;i>=0;i--)ip.push([pr[i][0]*.96,pr[i][1]])
 r3fLathe(b,lin,ip,seg,x,y,z,sx,sz,phi0,phiL)
}
// curved two-tone blade along +y (length len), edge toward +x, thickness th; tip 0 = point, 1 = square
function r3fBlade(b,cS,cE,len,w0,w1,curve,th,tip,x,y,z,rx,ry,rz){
 const n=r3fLo?3:5,S=[],M=[],E=[]
 for(let i=0;i<=n;i++){const t=i/n,yy=t*len,cx=curve*t*t,w=(w0+(w1-w0)*t)*(i===n?tip:1)
  S.push([cx-w*.45,yy]);M.push([cx+w*.02,yy]);E.push([cx+w*.55,yy])}
 const sp=[],ep=[],v=(arr,q,zz)=>arr.push(q[0],q[1],zz)
 const tS=i=>i===n&&tip<.2?0:th,tM=i=>i===n&&tip<.2?0:th*.55
 for(let i=0;i<n;i++){
  const a=S[i],bb=M[i],c=M[i+1],d=S[i+1]
  v(sp,a,tS(i));v(sp,bb,tM(i));v(sp,c,tM(i+1));v(sp,a,tS(i));v(sp,c,tM(i+1));v(sp,d,tS(i+1))
  v(sp,a,-tS(i));v(sp,c,-tM(i+1));v(sp,bb,-tM(i));v(sp,a,-tS(i));v(sp,d,-tS(i+1));v(sp,c,-tM(i+1))
  v(sp,a,tS(i));v(sp,d,tS(i+1));v(sp,d,-tS(i+1));v(sp,a,tS(i));v(sp,d,-tS(i+1));v(sp,a,-tS(i))
  const e0=E[i],e1=E[i+1]
  v(ep,bb,tM(i));v(ep,e0,0);v(ep,e1,0);v(ep,bb,tM(i));v(ep,e1,0);v(ep,c,tM(i+1))
  v(ep,bb,-tM(i));v(ep,e1,0);v(ep,e0,0);v(ep,bb,-tM(i));v(ep,c,-tM(i+1));v(ep,e1,0)
 }
 for(const [arr,col] of [[sp,cS],[ep,cE]]){
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(arr,3));g.computeVertexNormals()
  r3fAdd(b,g,col,x,y,z,rx,ry,rz)
 }
}
// lamellar chips around an ellipse: rows from y0 downwards, arc a0..a1 (lathe angle; front = PI/2)
function r3fLam(b,cA,cB,rows,y0,rh,r,sx,a0,a1,n,th){
 for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
  const a=a0+(a1-a0)*(i+.5)/n,w=Math.abs(a1-a0)/n*r*.95,rr=r+j*.25
  r3fBox(b,(i+j)%2?cA:cB,w,rh*1.12,th||.7,rr*sx*Math.sin(a),y0-j*rh*.92,rr*Math.cos(a),0,a,0)
 }
}
function r3fPre(b,m){b.pre=m?m.clone():null}
function r3fBuild(b){
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3))
 g.setAttribute('normal',new THREE.Float32BufferAttribute(b.n,3))
 g.setAttribute('color',new THREE.Float32BufferAttribute(b.c,3))
 g.setAttribute('color2',new THREE.Float32BufferAttribute(b.c2,3))
 g.setAttribute('aPiv',new THREE.Float32BufferAttribute(b.a,4))
 g.setAttribute('aKnee',new THREE.Float32BufferAttribute(b.k,2))
 g.setIndex(b.i)
 return g
}

// ---------- shared humanoid (6.5 heads, shaped torso, knee/elbow joints) ----------
// o: {H crown height, sw shoulder half width, hz leg spacing, tr torso girth, hr head radius, pal:{robe, light, trim,
// pants, shin, wrap, wrap2, boot, skin, hair, sleeve, fore}, skirt:{hem, flare, gap, back}, mask, beard:false, hunch}
function r3fHum(b,o){
 const H=o.H,P=o.pal
 const L={H,knee:H*.29,hip:H*.53,wst:H*.615,ch:H*.72,sh:H*.79,chin:H*.835}
 L.hr=o.hr||H*.077;L.hy=L.chin+L.hr*.95
 const hz=o.hz||H*.072,sw=o.sw||H*.17,tr=o.tr||1
 L.hz=hz;L.sw=sw;L.rw=H*.085*tr;L.rc=H*.118*tr;L.rh=H*.098*tr
 if(!o.seated)for(const sd of [-1,1]){
  const z=sd*hz,bn=sd<0?1:2
  r3fBone(b,bn,0,L.hip,z,0,L.knee)
  r3fSeg(b,P.pants,0,L.hip+1,z,0,L.knee,z,H*.06,H*.064,H*.046,5,1,0)
  r3fBone(b,bn+8,0,L.hip,z,0,L.knee)
  r3fSeg(b,P.shin||P.pants,0,L.knee+.4,z,0,H*.065,z,H*.046,H*.052,H*.03,5,1,1)
  if(P.wrap&&!r3fLo){r3fCyl(b,P.wrap,H*.05,H*.046,H*.055,-.2,H*.19,z,0,0,0,5,true);r3fCyl(b,P.wrap2||P.wrap,H*.043,H*.037,H*.05,-.1,H*.12,z,0,0,0,5,true)}
  r3fBox(b,P.boot,H*.15,H*.055,H*.07,H*.035,H*.028,z)
  if(!r3fLo)r3fBox(b,P.boot,H*.06,H*.08,H*.075,-H*.012,H*.075,z)
 }
 r3fBone(b,0)
 if(o.hunch){r3fMp.makeTranslation(0,L.hip,0).multiply(r3fMo.makeRotationZ(-o.hunch)).multiply(r3fMb.makeTranslation(0,-L.hip,0));r3fPre(b,b.pre?r3fMp.premultiply(b.pre):r3fMp)}
 // torso: hip, waist, chest wider than waist, shoulders, neck
 r3fLathe(b,P.robe,[[L.rh*.7,L.hip-1.5],[L.rh,L.hip-.5],[L.rw,L.wst],[L.rc,L.ch],[L.rc*.9,L.sh-.6],[H*.045,L.sh+1.6]],8,0,0,0,.74,1)
 // crossed collar V in the light tone + collar band
 const fx=L.rc*.74*.93
 if(!r3fLo){r3fBox(b,P.light,.7,H*.13,H*.02,fx,L.ch+H*.02,-H*.03,.5,0,-.18);r3fBox(b,P.light,.7,H*.13,H*.02,fx,L.ch+H*.02,H*.03,-.5,0,-.18)}
 if(P.trim&&!r3fLo)r3fLathe(b,P.trim,[[H*.062,L.sh+.2],[H*.05,L.sh+1.8]],8,0,0,0,.8,1)
 // belt
 r3fLathe(b,P.belt||P.trim||P.light,[[L.rw*1.12,L.wst-1.1],[L.rw*1.14,L.wst+1.1]],9,0,0,0,.78,1)
 // skirt: two side panels (split front + back so the legs swing through), lining in the light tone, hem band
 if(o.skirt){
  const S=o.skirt,hem=S.hem,rf=L.rh*(S.flare||1.35),gap=S.gap??.9,bk=S.back??.6
  const pr=[[rf,hem],[L.rh*1.12,L.hip-1],[L.rw*1.06,L.wst+.4]]
  const a0=Math.PI/2+gap/2,len=(Math.PI*2-gap-bk)/2
  r3fShell(b,P.robe,P.light,pr,4,0,0,0,.8,1,a0,len)
  r3fShell(b,P.robe,P.light,pr,4,0,0,0,.8,1,a0+len+bk,len)
  if(P.trim){r3fLathe(b,P.trim,[[rf*1.025,hem-.2],[rf*1.01,hem+1.4]],4,0,0,0,.8,1,a0,len);r3fLathe(b,P.trim,[[rf*1.025,hem-.2],[rf*1.01,hem+1.4]],4,0,0,0,.8,1,a0+len+bk,len)}
 }
 // neck + head
 r3fCyl(b,P.skin,H*.03,H*.036,H*.09,0,L.chin-.5,0,0,0,0,6,true)
 r3fSph(b,P.skin,L.hr,.15,L.hy,0,1.02,1.1,.88,8,6)
 r3fSph(b,P.hair||r3fC.hair,L.hr*1.03,-L.hr*.18,L.hy+L.hr*.14,0,1,1,.92,6,4)
 const hr=L.hr
 r3fBox(b,P.brow||'#3a2418',hr*.42,hr*.26,hr*1.4,hr*.94,L.hy+hr*.2,0,0,0,-.4)
 if(!o.mask)r3fBox(b,P.skin,hr*.34,hr*.5,hr*.3,hr*1,L.hy-hr*.12,0,0,0,.35)
 if(o.mask){r3fSph(b,o.mask,hr*1.02,.3,L.hy-hr*.42,0,1.06,.62,.98,7,3)}
 else if(o.beard!==false&&!r3fLo){
  r3fBone(b,48);r3fSph(b,P.hair||r3fC.hair,hr*.55,hr*.55,L.hy-hr*.78,0,1,1.15,1.2,6,4)
  r3fBone(b,64);r3fBox(b,P.hair||r3fC.hair,hr*.28,hr*.16,hr*.95,hr*.95,L.hy-hr*.42,0)
  r3fBone(b,0)
 }
 // elite eyes: faint gold chips under the brow
 r3fBone(b,16);r3fBox(b,r3fC.egold,.5,hr*.16,hr*.28,hr*1.04+.2,L.hy+hr*.02,-hr*.32);r3fBox(b,r3fC.egold,.5,hr*.16,hr*.28,hr*1.04+.2,L.hy+hr*.02,hr*.32);r3fBone(b,0)
 // shoulder caps
 if(!r3fLo)r3fSph(b,P.sleeve||P.robe,H*.052,0,L.sh-.6,-sw*.92,1,.9,1,5,3);if(!r3fLo)r3fSph(b,P.sleeve||P.robe,H*.052,0,L.sh-.6,sw*.92,1,.9,1,5,3)
 return L
}
// arm: sd -1 = left (z-), +1 = right. Free arms hang and swing (bones 3/4 + elbow); posed arms reach hand=[x,y,z]
function r3fArm(b,L,P,sd,hand,el){
 const H=L.H,z=sd*L.sw,sy=L.sh-.8,ua=H*.2,fa=H*.17,ru=H*.04,rf=H*.032
 if(!hand){
  const bn=sd<0?3:4,zz=z+sd*.4
  r3fBone(b,bn,0,sy,zz,0,sy-ua)
  r3fSeg(b,P.sleeve||P.robe,0,sy,zz,0,sy-ua,zz+sd*.5,ru*1.15,ru*1.25,ru,5,1,0)
  r3fBone(b,bn+8,0,sy,zz,0,sy-ua)
  r3fSeg(b,P.fore||P.skin,0,sy-ua,zz+sd*.5,0,sy-ua-fa,zz+sd*.7,rf*1.1,rf*1.1,rf*.8,5,1,1)
  if(!r3fLo)r3fSph(b,P.skin,rf*1.15,.2,sy-ua-fa-rf*.6,zz+sd*.7,1,1.25,.8,5,3)
  r3fBone(b,0);return
 }
 const e=el||[(hand[0])*.35-2,(sy+hand[1])/2-2,(z+hand[2])/2+sd*2.5]
 r3fSeg(b,P.sleeve||P.robe,0,sy,z,e[0],e[1],e[2],ru*1.15,ru*1.2,ru,5,1,0)
 r3fSeg(b,P.fore||P.skin,e[0],e[1],e[2],hand[0],hand[1],hand[2],rf*1.1,rf*1.1,rf*.85,5,1,1)
 if(!r3fLo)r3fSph(b,P.skin,rf*1.2,hand[0],hand[1],hand[2],1.1,1,1,5,3)
}
// elite officer kit: gold shoulder lamellae, gold collar ring, back pennant on a pole (flutters)
function r3fElite(b,L,top,o){
 o=o||{}
 const H=L.H,g=r3fC.egold,bx=o.bx??-L.rc*.74,sz=L.sw
 r3fBone(b,16)
 for(const sd of [-1,1]){
  r3fShell(b,g,'#6b3a66',[[H*.075,L.sh-H*.07],[H*.068,L.sh-H*.02],[H*.035,L.sh+H*.025]],6,0,0,sd*sz*.95,1.1,1,0,Math.PI*2)
  if(!r3fLo)r3fLathe(b,'#4a2452',[[H*.078,L.sh-H*.075],[H*.074,L.sh-H*.05]],6,0,0,sd*sz*.95,1.1,1)
 }
 r3fLathe(b,g,[[H*.066,L.sh+.1],[H*.054,L.sh+2.2]],8,0,0,0,.8,1)
 r3fLathe(b,g,[[L.rw*1.17,L.wst-1.3],[L.rw*1.19,L.wst+1.3]],9,0,0,0,.78,1)
 const px=bx-1.2,ty=top+H*(o.banner??.3)
 r3fSeg(b,'#3a2418',px,L.wst,0,px-2,ty,0,.7,.7,.6,5)
 r3fSph(b,g,1.1,px-2,ty+.6,0,1,1,1,6,4)
 r3fBone(b,21,px-2,ty-1,0)
 const pg=new THREE.BufferGeometry(),pw=14,ph=9,y1=ty-1.5
 pg.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0, -pw,-ph*.15,0, 0,-ph,0, 0,0,0, 0,-ph,0, -pw,-ph*.15,0],3));pg.computeVertexNormals()
 r3fAdd(b,pg,'#6a2f78',px-1.8,y1,0)
 r3fBox(b,g,pw*1.02,.9,.5,px-1.8-pw*.5,y1-ph*.07,0,0,0,-.08)
 r3fCyl(b,g,1.7,1.7,.7,px-6,y1-ph*.38,0,Math.PI/2,0,0,8)
 r3fBone(b,0)
}

// ---------- the seven models ----------
const r3fModels={
 bandit(){
  const b=r3fBuf(),C=r3fC
  const P={robe:'#662d29',light:'#aa5140',trim:'#c08a5a',belt:'#b89a68',pants:'#3a2b28',shin:'#2b2428',wrap:'#8a7a62',wrap2:'#5a4a3c',boot:'#1c1518',skin:C.skin,hair:C.hair,sleeve:'#662d29',fore:C.skin}
  const L=r3fHum(b,{H:50,pal:P,skirt:{hem:17,flare:1.45,gap:.95,back:.55},mask:'#1c1518'})
  // padded leather vest (open front), sleeves rolled: forearms bare
  r3fShell(b,'#4a3428','#2a1e18',[[L.rw*1.18,L.wst+1],[L.rc*1.08,L.ch],[L.rc*.98,L.sh-.4]],8,0,0,0,.76,1,Math.PI/2+.55,Math.PI*2-1.1)
  r3fArm(b,L,P,-1)
  r3fArm(b,L,P,1,[6,35.5,8.5],[3.5,31,11.5])
  // rope belt knot + variant gourd / coin string
  r3fSph(b,'#b89a68',1.3,L.rw*.8+.6,L.wst,-1.5,1,1,1,5,4)
  r3fBone(b,48);r3fSph(b,'#c99a5a',1.6,2,L.wst-4,-5.6,1,1,1,5,3);r3fSph(b,'#c99a5a',2.3,2,L.wst-7.2,-5.6,1,1.1,1,5,4);r3fBone(b,0)
  r3fBone(b,64);r3fBox(b,C.gold,1.2,4.6,1.2,3,L.wst-4.4,-6,0,0,.15);r3fBone(b,0)
  // straw hat: woven concentric bands, binding ring, dark underside, torn notch at the back right
  const hy=L.hy+L.hr*.35
  // (review: darker weathered straw #6e5638 / #5c4630, dark red binding band, brim ring 9.4 -> 7.8, rim 13.6 -> 11.3)
  r3fLathe(b,'#6e5638',[[4.6,hy+6.4],[1.2,hy+8.4],[0,hy+8.6]],10,0,0,0)
  if(!r3fLo)r3fLathe(b,'#5a1a14',[[5.4,hy+5.9],[4.6,hy+6.5]],10,0,0,0)
  r3fLathe(b,'#6e5638',[[7.8,hy+3.6],[5.4,hy+5.9]],10,0,0,0)
  r3fLathe(b,'#5c4630',[[11.3,hy+1],[7.8,hy+3.6]],10,0,0,0,1,1,.4,Math.PI*2-.45)
  r3fLathe(b,'#33271a',[[0,hy+7.6],[11.1,hy+.9]],10,0,0,0,1,1,.4,Math.PI*2-.45)
  r3fBone(b,16);r3fLathe(b,r3fC.egold,[[11.45,hy+.9],[11.5,hy+1.9]],10,0,0,0,1,1,.4,Math.PI*2-.45);r3fBone(b,0)
  r3fCone(b,'#6e5638',1.6,2.6,0,hy+9.4,0)
  if(!r3fLo)r3fBone(b,32);if(!r3fLo)r3fLathe(b,'#2a1e14',[[11.3,hy+.95],[11.4,hy+1.7]],10,0,0,0,1,1,.4,Math.PI*2-.45);r3fBone(b,0)
  // red neck rag streaming
  r3fBone(b,5,-2,L.sh+1,0);r3fSeg(b,C.red,-2,L.sh+1.5,0,-11,L.sh-3,-1.5,1.5,1.7,.6,4,.35);r3fBone(b,0)
  // DAO sabre resting on the shoulder: wrapped grip, ring pommel, guard, broad curved two-tone blade, red rag
  const hx=6,hyy=35.5,hz=8.5,ang=.64
  r3fSeg(b,'#2b2428',hx+3.4,hyy-2.6,hz,hx-.8,hyy+.8,hz,.75,.8,.75,5)
  if(!r3fLo){r3fAdd(b,new THREE.TorusGeometry(1.2,.38,3,7),C.bronze,hx+4.3,hyy-3.3,hz,0,0,.7)}
  r3fCyl(b,[C.bronze,C.egold],2.1,2.1,.7,hx-1,hyy+1,hz,0,0,ang,8)
  r3fBlade(b,C.spine,C.blade,26,3.3,4.4,2.6,.55,.55,hx-1.3,hyy+1.2,hz,0,0,ang)
  r3fBone(b,5,hx+4.3,hyy-3.6,hz);r3fBox(b,C.red,1.2,4,1.6,hx+4.6,hyy-5.8,hz,0,0,.3);r3fBone(b,0)
  r3fElite(b,L,hy+9)
  return {b,H:52,sh:39,hw:10,cyc:70,amp:.7,lean:.2,bob:1.6,kb:.12,arm:.55}
 },
 scout(){
  const b=r3fBuf(),C=r3fC
  const P={robe:'#a5622e',light:'#e09a4a',trim:'#5a3418',belt:'#5a3418',pants:'#4e2420',shin:C.skin,wrap:'#e8dcc0',wrap2:'#c9b48a',boot:'#3a2418',skin:C.skin,hair:C.hair,sleeve:'#a5622e',fore:'#a5622e'}
  const L=r3fHum(b,{H:40,pal:P,hunch:.48,skirt:{hem:13.5,flare:1.3,gap:1.2,back:.8},beard:true})
  // one bare arm (right), short vest
  r3fShell(b,'#7a4a24','#3a2418',[[L.rw*1.15,L.wst+.6],[L.rc*1.08,L.ch],[L.rc*.95,L.sh-.4]],8,0,0,0,.76,1,Math.PI/2+.5,Math.PI*2-1)
  r3fArm(b,L,P,-1)
  const PR=Object.assign({},P,{sleeve:C.skin,fore:C.skin});r3fArm(b,L,PR,1,[7,21.5,7.5],[1.5,23.5,9.5])
  // long knife held reversed along the forearm
  r3fSeg(b,'#2b2428',7,21.5,7.5,8.2,23.2,7.5,.6,.6,.6,4)
  r3fBlade(b,C.spine,C.blade,12,1.6,1.4,-.6,.35,0,6.8,21.2,7.6,0,0,2.55)
  // headband with two long streaming tails + a feather; short hair tuft
  const hy=L.hy
  r3fLathe(b,C.red,[[L.hr*1.05,hy+L.hr*.12],[L.hr*1.03,hy+L.hr*.5]],9,0,0,0,1.02,.9)
  r3fSph(b,C.hair,L.hr*.55,-L.hr*.3,hy+L.hr*1,0,1.2,.7,1,6,4)
  r3fBone(b,5,-L.hr,hy+L.hr*.3,0)
  r3fSeg(b,C.red,-L.hr,hy+L.hr*.3,-.8,-L.hr-11,hy-2,-2.5,1,1.2,.5,4,.3)
  r3fSeg(b,'#d9482f',-L.hr,hy+L.hr*.3,.8,-L.hr-9,hy-4,2,1,1.1,.5,4,.3)
  r3fBone(b,0)
  if(!r3fLo)r3fSeg(b,'#e8e2cf',-L.hr*.4,hy+L.hr*.4,-L.hr*.8,-L.hr*1.6,hy+L.hr*2.6,-L.hr*.9,.6,.9,.2,4,.3)
  // light pack with a rolled blanket across the back
  r3fBox(b,'#7a5a3a',4,7,8,-L.rc*.74-1.6,L.ch-1,0)
  r3fCyl(b,'#c9b48a',1.9,1.9,12,-L.rc*.74-2.4,L.sh+.5,0,Math.PI/2,0,0,7)
  r3fElite(b,L,hy+L.hr*1.4)
  return {b,H:40,sh:31,hw:7.5,cyc:62,amp:.85,lean:.32,bob:1.4,kb:.25,arm:.7}
 },
 guard(){
  const b=r3fBuf(),C=r3fC
  const P={robe:'#5a4630',light:'#96773f',trim:'#2e2418',belt:'#3a2a1c',pants:'#4a5160',shin:'#3a404c',wrap:'#7a6a50',wrap2:'#4a3a2a',boot:'#1c1518',skin:C.skin,hair:C.hair,sleeve:'#5a4630',fore:'#7a5a3a'}
  const L=r3fHum(b,{H:57,pal:P,hz:5,sw:10.5,tr:1.12,skirt:{hem:19,flare:1.5,gap:.8,back:.5}})
  // lamellar chest: 3 rows of plate chips in alternating tone (lo: banded shell)
  if(!r3fLo)r3fLam(b,'#96773f','#6e5630',3,L.ch+3,3.6,L.rc+.5,.8,Math.PI/2-1.35,Math.PI/2+1.35,6)
  else{r3fLathe(b,'#96773f',[[L.rw*1.15,L.wst+1],[L.rc*1.06,L.ch],[L.rc*.95,L.sh-1]],7,0,0,0,.8,1)}
  r3fArm(b,L,P,1,[4.5,30,14],[0,37,14.5])
  r3fArm(b,L,P,-1,[10,37,-9],[3,34,-12])
  // helmet: round bowl, brow band, 3-lame neck curtain, short red plume
  const hy=L.hy
  r3fLathe(b,C.steelD,[[L.hr*1.18,hy-.4],[L.hr*1.12,hy+L.hr*.6],[L.hr*.7,hy+L.hr*1.15],[0,hy+L.hr*1.32]],9,.2,0,0,1.02,.95)
  r3fLathe(b,'#c39b5f',[[L.hr*1.22,hy-.8],[L.hr*1.2,hy+.9]],9,.2,0,0,1.02,.95)
  for(let i=0;i<3;i++)r3fShell(b,i%2?'#56657a':'#4a5160',null,[[L.hr*1.32+i*.35,hy-1.8-i*2.1],[L.hr*1.2+i*.3,hy-.2-i*2.1]],7,0,0,0,1,1,Math.PI+.1,Math.PI-.2)
  r3fCone(b,'#c39b5f',.9,2.5,0,hy+L.hr*1.45,0)
  r3fBone(b,5,0,hy+L.hr*1.6,0);r3fSeg(b,'#c9392b',0,hy+L.hr*1.6,0,-6,hy+L.hr*1.4+3,0,1.5,2.3,.8,5,.6);r3fBone(b,0)
  // round shield toward the hero: plank wood, bronze rim + boss, 4 rivets, painted red quartered mark
  const sx=12,sy2=35,sz=-13
  r3fCyl(b,'#4a2f20',12.5,12.5,2.2,sx,sy2,sz,0,0,Math.PI/2,14)
  r3fCyl(b,['#c39b5f',C.egold],13.4,13.4,2.8,sx,sy2,sz,0,0,Math.PI/2,14,true)
  r3fBox(b,'#3a2418',.5,24,.5,sx+1.15,sy2,sz-4);r3fBox(b,'#3a2418',.5,24,.5,sx+1.15,sy2,sz+4)
  r3fBox(b,'#a8322a',.4,20,2.2,sx+1.2,sy2,sz);r3fBox(b,'#a8322a',.4,2.2,20,sx+1.2,sy2,sz)
  r3fSph(b,['#c39b5f',C.egold],3.4,sx+1.3,sy2,sz,.6,1,1,8,5)
  // spear held over the shield rim: shaft, red tassel, leaf head
  r3fSeg(b,C.leather,4,12,14.5,4,86,14.5,.85,.85,.8,5)
  r3fBone(b,5,4,84,14.5);r3fCone(b,'#c9392b',1.8,4.5,4,82,14.5,Math.PI,0,0,6);r3fBone(b,0)
  r3fBox(b,['#c39b5f',C.egold],1.6,1.2,1.6,4,86.4,14.5)
  r3fCone(b,C.blade,2.4,11,4,92.5,14.5,0,0,0,4,1,.35)
  r3fElite(b,L,hy+L.hr*1.4)
  return {b,H:64,sh:50,hw:13,cyc:80,amp:.55,lean:.1,bob:1.3,kb:.32,arm:.3}
 },
 archer(){
  const b=r3fBuf(),C=r3fC
  const P={robe:'#27503a',light:'#4f8a5e',trim:'#c9b48a',belt:'#3a2418',pants:'#2b2a22',shin:'#2b2428',wrap:'#7a6a50',wrap2:'#4a3a2a',boot:'#1c1518',skin:C.skin,hair:C.hair,sleeve:'#27503a',fore:'#4f8a5e'}
  const L=r3fHum(b,{H:46,pal:P,skirt:{hem:15,flare:1.35,gap:.9,back:.6}})
  // one-shoulder leather chest guard on the bow side + strap
  r3fShell(b,'#6a4a2c','#3a2418',[[L.rw*1.15,L.wst+2],[L.rc*1.08,L.ch],[L.rc*.95,L.sh-.3]],6,0,0,0,.78,1,Math.PI*.5,Math.PI*.75)
  r3fSeg(b,'#3a2418',L.rc*.6,L.sh,-5,L.rc*.6,L.wst,5,.7,.7,.7,4,.4)
  // bow arm forward (left), bracer; draw hand at the string (right) pulls back on wind-up (bone 6)
  const gx=15,gy=32,gz=-3
  const PB=Object.assign({},P,{fore:'#6a4a2c'});r3fArm(b,L,PB,-1,[gx,gy,gz],[7,34,-8])
  // recurve bow: dark limbs, pale tips, red grip wrap, string
  const R=20.5,A=1.05
  r3fAdd(b,new THREE.TorusGeometry(R,1.1,4,r3fLo?8:14,A*2),'#3a2a1c',gx-R+2,gy,gz,0,0,-A)
  if(!r3fLo){for(const s of [-1,1]){const a=s*A;r3fSeg(b,'#e8dcc0',gx-R+2+Math.cos(a)*R,gy+Math.sin(a)*R,gz,gx-R+2+Math.cos(a)*R+2.4,gy+Math.sin(a)*R+s*2.6,gz,1,1,.6,4)}}
  r3fCyl(b,C.red,1.6,1.6,4.2,gx+2,gy,gz,0,0,0,6)
  const sxS=gx-R+2+Math.cos(A)*R
  r3fSeg(b,'#f3e6c8',sxS,gy-Math.sin(A)*R,gz,sxS,gy+Math.sin(A)*R,gz,.35,.35,.35,3)
  r3fBone(b,6)
  r3fArm(b,L,P,1,[sxS+.5,gy+.5,gz+1.5],[3,31,10])
  r3fSeg(b,'#d9c9a0',sxS-1,gy+.5,gz+.5,gx+4,gy+.5,gz+.5,.35,.35,.35,3)
  r3fCone(b,'#fff6d0',.9,2.6,gx+5.2,gy+.5,gz+.5,0,0,-Math.PI/2,4)
  r3fBone(b,0)
  // narrow flat-topped straw hat + chin cord
  const hy=L.hy+L.hr*.5
  // (review: darker straw #5c4630 brim / #6e5638 crown, dark red band, brim 10.5 -> 8.7)
  r3fLathe(b,'#5c4630',[[8.7,hy-.7],[6.6,hy+.9],[4.2,hy+2.6]],10,0,0,0)
  r3fLathe(b,'#6e5638',[[4.2,hy+2.6],[4.4,hy+4.2],[0,hy+4.4]],10,0,0,0)
  r3fLathe(b,'#33271a',[[0,hy+2.5],[8.5,hy-.8]],10,0,0,0)
  r3fLathe(b,['#5a1a14',C.egold],[[4.5,hy+2.4],[4.55,hy+3.4]],10,0,0,0)
  if(!r3fLo)r3fSeg(b,'#e8dcc0',L.hr*.6,L.hy-L.hr*.9,-L.hr*.7,L.hr*.6,L.hy-L.hr*.9,L.hr*.7,.4,.4,.4,3)
  // back quiver with 5 pale-fletched arrows; hip quiver strap
  const qx=-L.rc*.74-2
  r3fSeg(b,'#5a3a22',qx,L.wst-1,2,qx-3,L.sh+5,-2,2.2,2.4,2.2,6)
  r3fLathe(b,C.red,[[2.5,0],[2.5,1.6]],6,qx-2.4,L.sh+2.5,-1.2,1,1,0,0,0,0,-.33)
  for(let i=0;i<(r3fLo?3:5);i++){const ox=qx-3.4+(i%3)*1.1-1,oz=-2.6+i*1.1
   r3fSeg(b,'#d9c9a0',ox+.6,L.sh+4,oz,ox-.6,L.sh+8,oz,.3,.3,.3,3)
   r3fBox(b,'#e8e2cf',1.2,3.2,1.6,ox-.7,L.sh+8.4,oz,0,0,.35)}
  r3fElite(b,L,hy+4.4,{bx:qx})
  return {b,H:46,sh:35,hw:8,cyc:68,amp:.65,lean:.15,bob:1.5,kb:.15,arm:.25}
 },
 rider(){
  const b=r3fBuf(),C=r3fC,hc=['#6b4a2a','#241c1a'],lg=['#3a2616','#141012'],mn='#1e1612',hf='#141012'
  // ---- horse (legs: 1/2 front L/R, 3/4 hind L/R with knee/hock pivots) ----
  r3fLathe(b,hc,[[0,-25],[8,-23.5],[10.6,-16],[11.2,-4],[10.6,8],[9,16],[6,21],[0,23]],10,0,29,0,1,.8,0,0,0,0,-Math.PI/2)
  r3fSph(b,hc,1,-15,31,0,10.5,10,8.4,9,6)
  r3fSph(b,hc,1,14,28.5,0,9,10,8,8,6)
  r3fSeg(b,hc,14,31,0,26,47,0,7.4,5.8,3.9,8,.6)
  r3fSeg(b,hc,25.5,49,0,36.5,40,0,3.7,3.5,2.3,7,.72)
  r3fSph(b,hc,1,27.5,45,0,4.4,3.8,2.9,7,5)
  r3fSph(b,lg,1,36.4,40.2,0,2.7,2.5,2.1,6,4)
  r3fCone(b,hc,1,3.6,25,51.4,-1.6,-.25,0,.2,5);r3fCone(b,hc,1,3.6,25,51.4,1.6,.25,0,.2,5)
  r3fBox(b,'#0a0808',1,1,5.4,30.5,46.2,0)
  r3fBone(b,48);r3fBox(b,'#e8dcc8',3.2,8.2,1.6,32.5,44.6,0,0,0,.85);r3fSph(b,'#e8dcc8',1,4,25.5,0,9,7,9.4,8,5);r3fBone(b,0)
  // mane (5 strips) + forelock, tail (3 strips): flutter
  for(let i=0;i<(r3fLo?3:5);i++){const t=i/(r3fLo?2:4),rx=15.5+t*9.5,ry=38+t*11
   r3fBone(b,5,rx,ry,0);r3fSeg(b,mn,rx,ry,0,rx-6.5,ry+.5-t,(i%2?1:-1)*1.2,1.5,1.7,.4,4,.35,2)}
  r3fBone(b,5,-24,33,0)
  r3fSeg(b,mn,-24,33.5,0,-35,23,-1.6,2.2,2.4,.6,5,.5);r3fSeg(b,mn,-24,33,0,-33,19,1.4,1.8,2,.5,5,.5)
  if(!r3fLo)r3fSeg(b,mn,-24,34,0,-36,27,0,1.6,1.8,.5,4,.5)
  r3fBone(b,0)
  for(const sd of [-1,1]){
   const z=sd*5.2,f=sd<0?1:2,h=sd<0?3:4
   r3fBone(b,f,15,26,z,16,13);r3fSeg(b,hc,15,28,z,16,13,z,3.7,3.4,2.1,6,1,0)
   r3fBone(b,f+8,15,26,z,16,13);r3fSeg(b,lg,16,13.4,z,16,3.4,z,1.8,1.5,1.6,5,1,1);r3fBox(b,hf,3.8,2.8,3.4,16.6,1.5,z)
   r3fBone(b,h,-16,29,z,-19.5,13);r3fSeg(b,hc,-14.5,31,z,-19.5,13,z,4.6,4,2.1,6,1,0)
   r3fBone(b,h+8,-16,29,z,-19.5,13);r3fSeg(b,lg,-19.5,13.4,z,-18.5,3.4,z,1.9,1.5,1.6,5,1,1);r3fBox(b,hf,3.8,2.8,3.4,-17.9,1.5,z)
  }
  r3fBone(b,0)
  // tack: saddle cloth with gold border, saddle, breast strap with 3 bronze discs, red throat tassel
  r3fBox(b,['#8a2b22','#5a2a62'],14,.9,17.5,-1,38.7,0)
  for(const sd of [-1,1]){r3fBox(b,['#8a2b22','#5a2a62'],13,8,.7,-1,34.6,sd*9.1);r3fBox(b,C.egold,13.6,1.1,.8,-1,30.5,sd*9.2)}
  r3fBox(b,'#4a2e1c',11,2.2,9,-1,40,0);r3fBox(b,'#4a2e1c',2,3.6,8,-6.2,41,0);r3fBox(b,'#4a2e1c',2,3,5,4.6,41,0)
  r3fBox(b,'#3a2416',1.2,1.4,15,22,30.5,0,0,0,.2)
  for(let i=-1;i<=1;i++)r3fCyl(b,C.bronze,1.3,1.3,.6,22.8,30.6,i*4.5,0,0,Math.PI/2+.2,7)
  r3fCone(b,C.red,1.4,4,23.4,26.5,0,Math.PI,0,0,6)
  // ---- rider (bandit palette) seated, fur cap with ear flaps, streaming cape, couched lance + pennon ----
  const P={robe:'#662d29',light:'#aa5140',trim:'#c08a5a',belt:'#b89a68',pants:'#3a2b28',boot:'#1c1518',skin:C.skin,hair:C.hair,sleeve:'#662d29',fore:'#4e2420'}
  r3fMp.makeTranslation(-1.5,41-50*.53,0);r3fPre(b,r3fMp)
  const L=r3fHum(b,{H:50,pal:P,seated:true,skirt:{hem:23,flare:1.5,gap:1,back:.7}})
  for(const sd of [-1,1]){const z=sd*L.hz
   r3fSeg(b,P.pants,0,L.hip,z,7,L.hip-6,sd*(L.hz+5),3,3.2,2.4,5,1,2)
   r3fSeg(b,P.pants,7,L.hip-6,sd*(L.hz+5),5,L.hip-16,sd*(L.hz+5.6),2.4,2.5,1.8,5,1,0)
   r3fBox(b,P.boot,6,3,3.2,6.5,L.hip-17,sd*(L.hz+5.6));r3fBox(b,'#2a2420',4,.8,3.6,6.4,L.hip-18.8,sd*(L.hz+5.6))}
  r3fArm(b,L,P,-1,[9,L.wst+2,-3],[4,L.wst+3,-9])
  r3fArm(b,L,P,1,[8,L.wst+3.6,7.5],[-2,L.wst+3,10])
  const hy=L.hy
  r3fLathe(b,'#4a3426',[[L.hr*1.15,hy+L.hr*.1],[L.hr*1.05,hy+L.hr*.8],[L.hr*.5,hy+L.hr*1.35],[0,hy+L.hr*1.45]],9,0,0,0,1.02,.95)
  r3fLathe(b,['#c8b89a',C.egold],[[L.hr*1.35,hy-.2],[L.hr*1.35,hy+1.4],[L.hr*1.1,hy+2]],9,0,0,0,1.02,.95)
  for(const sd of [-1,1])r3fBox(b,'#c8b89a',2.4,4.6,1.2,-.4,hy-2,sd*L.hr*1.05,sd*.15,0,0)
  r3fBone(b,5,-2.5,L.sh+1,0);r3fBox(b,'#aa5140',13,.8,12,-9,L.sh-2.5,0,0,0,.42);r3fBone(b,0)
  r3fSeg(b,'#5a3a22',-22,L.wst+6,7.5,36,L.wst+3,7.5,.95,.95,.9,5)
  r3fCone(b,C.blade,1.9,8,40,L.wst+2.8,7.5,0,0,-Math.PI/2-.05,4,1,.35)
  r3fBox(b,['#c39b5f',C.egold],1.4,2.2,2.2,35.6,L.wst+3,7.5)
  r3fBone(b,5,33,L.wst+3.5,7.5);r3fBox(b,C.red,8.5,4.2,.4,28.8,L.wst+1.6,7.5,0,0,-.08);r3fBone(b,0)
  r3fPre(b,null)
  r3fMp.makeTranslation(-1.5,41-50*.53,0);r3fPre(b,r3fMp)
  r3fElite(b,L,hy+L.hr*1.4)
  r3fPre(b,null)
  return {b,H:66,sh:53,hw:7,cyc:110,amp:.7,lean:.1,bob:2.2,gallop:1,s:.82}
 },
 warden(){
  const b=r3fBuf(),C=r3fC
  const P={robe:'#3c4a5c',light:'#6f84a0',trim:'#c39b5f',belt:'#2a2a30',pants:'#3a4250',shin:'#4a5466',boot:'#1c1518',skin:C.skin,hair:C.hair,sleeve:'#3c4a5c',fore:'#56657a',brow:'#2a1e18'}
  const L=r3fHum(b,{H:66,pal:P,hz:6,sw:15,tr:1.3,hr:5.5,skirt:{hem:21,flare:1.45,gap:.7,back:.45}})
  // greaves (thick tubes) in the leg bones
  for(const sd of [-1,1]){r3fBone(b,(sd<0?1:2)+8,0,L.hip,sd*L.hz,0,L.knee);r3fCyl(b,'#56657a',4.1,3.4,11,0,10.5,sd*L.hz,0,0,0,7);r3fBone(b,0)}
  // breastplate + lamellar skirt (2 rows of chips), wide belt with ring buckle and two tassets
  r3fShell(b,'#4e5d72','#2a3442',[[L.rw*1.22,L.wst+1.5],[L.rc*1.1,L.ch],[L.rc*.96,L.sh-.3]],9,0,0,0,.8,1)
  if(!r3fLo)r3fLam(b,'#6f84a0','#4e5d72',2,L.wst-3,4.2,L.rh*1.32,.82,Math.PI/2+.4,Math.PI*2.5-.4,9,.8)
  else r3fLathe(b,'#56657a',[[L.rh*1.48,L.wst-9],[L.rh*1.36,L.wst-1]],7,0,0,0,.82,1)
  r3fLathe(b,['#2a2a30','#3a1a40'],[[L.rw*1.3,L.wst-1.8],[L.rw*1.32,L.wst+2]],9,0,0,0,.8,1)
  r3fAdd(b,new THREE.TorusGeometry(1.8,.55,4,r3fLo?6:10),['#c39b5f',C.egold],L.rw*1.06+.4,L.wst,0,0,Math.PI/2,0)
  for(const sd of [-1,1])r3fBox(b,'#4e5d72',2,9,5.5,L.rw*.75,L.wst-6,sd*4.6,0,0,-.08)
  r3fCyl(b,C.jade,2.6,2.6,.8,L.rc*.82+.6,L.ch+1,0,0,0,Math.PI/2,10)
  r3fCyl(b,'#c39b5f',3.2,3.2,.6,L.rc*.82+.3,L.ch+1,0,0,0,Math.PI/2,10)
  // huge 3-lame pauldrons with a bronze rim
  for(const sd of [-1,1])for(let i=0;i<3;i++){const r=8.4-i*1.2,yy=L.sh+1.2-i*3
   r3fShell(b,i%2?'#56657a':'#6f84a0',i===0?'#2a3442':null,[[r,yy-3],[r*.88,yy],[r*.4,yy+1.6]],6,0,0,sd*(L.sw+.5),1,1,sd<0?Math.PI/2:-Math.PI/2,Math.PI)
   if(i===2&&!r3fLo)r3fLathe(b,['#c39b5f',C.egold],[[r*1.01,yy-3.2],[r*1.02,yy-2.2]],7,0,0,sd*(L.sw+.5),1,1,sd<0?Math.PI/2:-Math.PI/2,Math.PI)}
  // vambraces via sleeve/fore colours; tower shield on the left arm, guandao in the right hand
  r3fArm(b,L,P,-1,[13,38,-11],[6,46,-17])
  r3fArm(b,L,P,1,[8.5,42,18.5],[3,40,19])
  const sx=16,sy=37,sz=-14
  r3fBox(b,['#3c4a5c','#4a2452'],2.6,34,21,sx,sy,sz)
  r3fBox(b,['#c39b5f',C.egold],3,35,1.6,sx-.1,sy,sz-10.6);r3fBox(b,['#c39b5f',C.egold],3,35,1.6,sx-.1,sy,sz+10.6)
  r3fBox(b,['#c39b5f',C.egold],3,1.6,21.6,sx-.1,sy+17,sz);r3fBox(b,['#c39b5f',C.egold],3,1.6,21.6,sx-.1,sy-17,sz)
  if(!r3fLo){r3fBox(b,'#56657a',.4,30,.6,sx+1.4,sy,sz-5.2);r3fBox(b,'#56657a',.4,30,.6,sx+1.4,sy,sz+5.2)}
  r3fCyl(b,'#c39b5f',4.4,4.4,.8,sx+1.4,sy+3,sz,0,0,Math.PI/2,10)
  r3fCyl(b,C.jade,3,3,.9,sx+1.7,sy+3,sz,0,0,Math.PI/2,10)
  // guandao: shaft 80, butt spike, red tassel, broad curved blade with back-spike notch
  r3fSeg(b,'#3a2418',9,10,19,9,80,19,1,1,.95,6)
  r3fCone(b,'#56657a',1.1,4,9,8,19,Math.PI,0,0,5)
  r3fCyl(b,['#c39b5f',C.egold],1.6,1.6,1.6,9,80.3,19,0,0,0,7)
  r3fBone(b,5,9,80,19);r3fCone(b,'#c9392b',2,6,8,77,19,Math.PI,0,0,6);r3fBone(b,0)
  r3fBlade(b,C.spine,C.blade,22,5.2,7.2,3.6,.75,.2,9.4,80.6,19,0,0,0)
  r3fCone(b,C.spine,1.2,4.4,6.4,85,19,0,0,1.1,4,1,.4)
  // tall helm: bowl, cheek plates, spike crest, blue-grey horsehair tail
  const hy=L.hy
  r3fLathe(b,'#4e5d72',[[L.hr*1.2,hy-.6],[L.hr*1.15,hy+L.hr*.6],[L.hr*.75,hy+L.hr*1.2],[L.hr*.2,hy+L.hr*1.55],[0,hy+L.hr*1.6]],9,.2,0,0,1.02,.95)
  r3fLathe(b,['#c39b5f',C.egold],[[L.hr*1.24,hy-1],[L.hr*1.22,hy+.8]],9,.2,0,0,1.02,.95)
  for(const sd of [-1,1])r3fBox(b,'#56657a',3.6,5.4,.9,L.hr*.35,hy-L.hr*.55,sd*L.hr*1.02,sd*.12,0,.15)
  r3fCone(b,'#c39b5f',1.1,6.5,0,hy+L.hr*1.6+3,0,0,0,0,5)
  r3fBone(b,5,-L.hr*.5,hy+L.hr*1.3,0);r3fSeg(b,'#9aa8bc',-L.hr*.5,hy+L.hr*1.3,0,-L.hr*2.6,hy-4,0,1.6,2.2,.8,5,.5);r3fBone(b,0)
  r3fElite(b,L,hy+L.hr*1.6+5)
  return {b,H:74,sh:54,hw:16,cyc:90,amp:.5,lean:.08,bob:1.2,kb:.22,arm:.2}
 },
 thief(){
  const b=r3fBuf(),C=r3fC
  const P={robe:'#1f3a34',light:'#3f6048',trim:'#12221e',belt:'#5a4a30',pants:'#1d1b28',shin:'#1d1b28',wrap:'#3a3448',wrap2:'#26222e',boot:'#141218',skin:C.skin,hair:'#1d1b28',sleeve:'#1f3a34',fore:'#1f3a34'}
  const L=r3fHum(b,{H:46,pal:P,hunch:.55,mask:'#26222e',skirt:{hem:16,flare:1.3,gap:1,back:.7}})
  r3fArm(b,L,P,-1,[9,26,-8],[3,30,-9])
  r3fArm(b,L,P,1,[-4,L.sh+3,7],[-2,L.ch,9])
  r3fBlade(b,C.spine,C.blade,7,1.4,1.2,1.2,.3,0,9.5,25.6,-8,0,0,-1.3)
  // hood with a short peak; pale eye chips
  const hy=L.hy
  r3fLathe(b,'#1d1b28',[[L.hr*1.25,hy-L.hr*.9],[L.hr*1.3,hy+L.hr*.2],[L.hr*.9,hy+L.hr*1.1],[0,hy+L.hr*1.3]],9,-.3,0,0,1.02,.95,Math.PI*.5+.8,Math.PI*2-1.6)
  r3fCone(b,'#1d1b28',L.hr*.6,L.hr*1.6,-L.hr*.9,hy+L.hr*1.15,0,0,0,1.25,5)
  r3fBox(b,'#e8f0e0',.5,.7,1.1,L.hr*1,hy+L.hr*.02,-L.hr*.32);r3fBox(b,'#e8f0e0',.5,.7,1.1,L.hr*1,hy+L.hr*.02,L.hr*.32)
  // the SACK: bulging bundle tied with rope, a patch, jade/gold treasures poking out, a dangling coin string
  const kx=-L.rc*.74-6,ky=L.sh-2
  r3fSph(b,'#8a7a5a',1,kx,ky,0,8.6,9.4,8.6,10,7)
  r3fSph(b,'#6e5f42',1,kx-1,ky-5,0,7.4,4,7.4,8,4)
  r3fLathe(b,'#b89a68',[[2.4,0],[2.2,1.4]],7,kx+.4,ky+8.3,0)
  r3fCone(b,'#8a7a5a',2.8,4,kx+.4,ky+11,0,0,0,0,6)
  if(!r3fLo)r3fBox(b,'#a8946a',.6,4,4,kx+7.6,ky-1,3.4,0,.5,.2)
  r3fSeg(b,'#b89a68',kx+4,ky+6,0,4,L.sh,0,.6,.6,.6,4)
  r3fSph(b,[C.jade,C.jade,1.7],1.6,kx+2,ky+9.6,2.2,1,1.4,1,5,4)
  r3fBox(b,['#ffda79','#ffda79',1.6],2.2,2.2,2.2,kx-2,ky+9,-1.6,.5,.5,0)
  r3fSph(b,['#ffda79','#ffda79',1.5],1.3,kx-1,ky+9.6,2.6,1,1,1,5,4)
  r3fBone(b,5,kx+5,ky-4,4)
  for(let i=0;i<3;i++)r3fCyl(b,C.gold,1.1,1.1,.5,kx+5,ky-5.5-i*1.6,5,Math.PI/2,0,0,6)
  r3fBone(b,0)
  r3fElite(b,L,hy+L.hr*1.4,{bx:kx-3})
  return {b,H:48,sh:36,hw:8,cyc:64,amp:.8,lean:.28,bob:1.8,kb:.35,arm:.5}
 }
}

// ---------- materials (toon + rim; shader-side limb pose) ----------
const r3fGLSL=`
attribute vec4 aPiv;attribute vec2 aKnee;attribute vec4 aSwing;attribute vec4 aBend;attribute vec4 aMisc;
uniform float uTime;uniform float uInk;
float r3fHid=0.;
vec2 r3fR2(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(v.x*c-v.y*s,v.x*s+v.y*c);}
vec3 r3fDef(vec3 p,inout vec3 n){
 int code=int(aPiv.w+.5);int bone=code&7;int vis=code>>4;
 float el=aMisc.x,va=aMisc.y;
 if((vis==1&&el<.5)||(vis==2&&el>.5)||(vis==3&&va>.5)||(vis==4&&va<.5)){r3fHid=1.;return aPiv.xyz;}
 if(bone==0)return p;
 if(bone==5){vec3 d=p-aPiv.xyz;float L=length(d);float w=sin(uTime*8.+aMisc.z-L*.3)*L*.09;p.z+=w;p.y+=abs(w)*.2;return p;}
 if(bone==6){
  if(vis==5&&aMisc.w<0.){r3fHid=1.;return aPiv.xyz;}
  float pull=max(0.,aMisc.w);
  if((code&8)!=0){
   float weight=clamp(abs(p.y-aPiv.y)/aKnee.x,0.,1.);
   pull*=weight;
  }
  p.x-=pull;return p;
 }
 float sw=bone==1?aSwing.x:bone==2?aSwing.y:bone==3?aSwing.z:aSwing.w;
 if((code&8)!=0){float kb=bone==1?aBend.x:bone==2?aBend.y:bone==3?aBend.z:aBend.w;p.xy=r3fR2(p.xy-aKnee,kb)+aKnee;n.xy=r3fR2(n.xy,kb);}
 p.xy=r3fR2(p.xy-aPiv.xy,sw)+aPiv.xy;n.xy=r3fR2(n.xy,sw);
 return p;
}
`
// Baked positions and normals share an atlas. The geometry supplies a vertex index
// and each instance supplies the stride phase and movement blend.
const r3fBakedGLSL=`
attribute float aVertex;
attribute vec2 aPose;
uniform sampler2D uEnemyPose;
uniform vec4 uEnemyLayout; // vertex count, cycle frame count, stationary frame, atlas width
uniform float uEnemyAction; // Archer: 1, Rider: -1
vec3 r3fSample(float frame,float channel){
 int index=int((frame*uEnemyLayout.x+aVertex)*2.+channel);
 int width=int(uEnemyLayout.w);
 return texelFetch(uEnemyPose,ivec2(index%width,index/width),0).xyz;
}
vec3 r3fPose(float channel){
 float frame=fract(aPose.x)*uEnemyLayout.y;
 float from=floor(frame),to=mod(from+1.,uEnemyLayout.y);
 float idle=uEnemyLayout.z,mv=aPose.y;
 vec3 rest=r3fSample(idle,channel);
 vec3 value=mix(rest,mix(r3fSample(from,channel),r3fSample(to,channel),fract(frame)),mv);
 if(uEnemyAction>.5&&aMisc.w!=0.){
  float first=uEnemyLayout.y;
  if(aMisc.w<0.)value+=-aMisc.w*(r3fSample(first+2.,channel)-rest);
  else{
   float draw=clamp(aMisc.w/3.,0.,2.);
   vec3 halfDraw=r3fSample(first,channel);
   value+=draw<1.?mix(rest,halfDraw,draw)-rest:mix(halfDraw,r3fSample(first+1.,channel),draw-1.)-rest;
  }
 }
 return value;
}
float r3fMountLift(float frame){
 int index=int(frame*uEnemyLayout.x*2.),width=int(uEnemyLayout.w);
 return texelFetch(uEnemyPose,ivec2(index%width,index/width),0).w;
}
vec3 r3fDef(vec3 p,inout vec3 n){
 if(aVertex<0.){
  p=r3fClassic(p,n);
  if(uEnemyAction<-.5){
   float frame=fract(aPose.x)*uEnemyLayout.y,from=floor(frame),to=mod(from+1.,uEnemyLayout.y);
   p.y+=mix(r3fMountLift(from),r3fMountLift(to),fract(frame))*aPose.y;
  }
  return p;
 }
 n=normalize(r3fPose(1.));
 return r3fPose(0.);
}
`
function r3fMats(baked){
 const deformation=baked?r3fGLSL.replace('r3fDef(','r3fClassic(')+r3fBakedGLSL:r3fGLSL
 const bindBaked=sh=>{if(baked){
  sh.uniforms.uEnemyPose={value:baked.texture}
  sh.uniforms.uEnemyLayout={value:baked.layout}
  sh.uniforms.uEnemyAction={value:baked.action}
 }}
 const mat=new THREE.MeshToonMaterial({color:0xffffff,gradientMap:r3Ramp(),vertexColors:true,side:baked?THREE.DoubleSide:THREE.FrontSide})
 mat.onBeforeCompile=sh=>{
  sh.uniforms.uTime=r3fUni.uTime;sh.uniforms.uInk=r3fUni.uInk;sh.uniforms.uRim=r3fUni.uRim;sh.uniforms.uTint=r3fUni.uTint
  bindBaked(sh)
  sh.vertexShader=(baked?'':'attribute vec3 color2;\n')+deformation+sh.vertexShader
   .replace('#include <color_vertex>',baked?THREE.ShaderChunk.color_vertex:THREE.ShaderChunk.color_vertex.replace('vColor *= color;','vColor *= mix(color,color2,aMisc.x);'))
   .replace('#include <beginnormal_vertex>','vec3 r3fN=normal;vec3 r3fP=r3fDef(position,r3fN);vec3 objectNormal=r3fN;\n#ifdef USE_TANGENT\nvec3 objectTangent=vec3(tangent.xyz);\n#endif')
   .replace('#include <begin_vertex>','vec3 transformed=r3fP;')
  sh.fragmentShader='uniform vec3 uRim;uniform vec3 uTint;\n'+sh.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=uTint;').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n{float r3fF=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.6);vec3 r3fUpV=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);totalEmissiveRadiance+=uRim*r3fF*(.2+.4*max(dot(normal,r3fUpV),0.))*diffuseColor.rgb;}')
 }
 mat.customProgramCacheKey=()=>baked?'r3f-toon-baked':'r3f-toon-1'
 const ink=new THREE.MeshBasicMaterial({color:new THREE.Color('#0b1719'),side:THREE.BackSide})
 ink.onBeforeCompile=sh=>{
  sh.uniforms.uTime=r3fUni.uTime;sh.uniforms.uInk=r3fUni.uInk
  bindBaked(sh)
  const inkScale=baked?'(aVertex<0.?1.:.18)':'1.'
  sh.vertexShader=deformation+sh.vertexShader.replace('#include <begin_vertex>',
   'vec3 r3fN=normal;vec3 transformed=r3fDef(position,r3fN);transformed+=normalize(r3fN)*uInk*'+inkScale+'*(1.-r3fHid);')
 }
 ink.customProgramCacheKey=()=>baked?'r3f-ink-baked':'r3f-ink-1'
 if(baked)return {mat,ink}
 const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking})
 depth.onBeforeCompile=sh=>{
  sh.uniforms.uTime=r3fUni.uTime;sh.uniforms.uInk=r3fUni.uInk
  sh.vertexShader=r3fGLSL+sh.vertexShader.replace('#include <begin_vertex>','vec3 r3fN=normal;vec3 transformed=r3fDef(position,r3fN);')
 }
 depth.customProgramCacheKey=()=>'r3f-depth-1'
 // main-pass material of the shadow proxies: never really drawn (r3fShB), DoubleSide so the proxy casts from both faces
 const sh=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:THREE.DoubleSide,fog:false})
 return {mat,ink,depth,sh}
}

// ---------- setup ----------
function r3fMakeMesh(geo,mat,cap){
 const m=new THREE.InstancedMesh(geo,mat,cap)
 m.frustumCulled=false;m.count=0
 m.setColorAt(0,r3fCol.setRGB(1,1,1))
 m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.instanceColor.setUsage(THREE.DynamicDrawUsage)
 return m
}
function r3fLod(geo,M,cap){
 const ia=n=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4);a.setUsage(THREE.DynamicDrawUsage);geo.setAttribute(n,a);return a}
 const o={geo,sw:ia('aSwing'),bd:ia('aBend'),mi:ia('aMisc'),n:0,cap,tris:geo.index.count/3,verts:geo.attributes.position.count}
 o.body=r3fMakeMesh(geo,M.mat,cap);o.body.customDepthMaterial=M.depth
 o.ink=new THREE.InstancedMesh(geo,M.ink,cap);o.ink.instanceMatrix=o.body.instanceMatrix;o.ink.frustumCulled=false;o.ink.count=0
 // Shadow caster: a <=250-triangle proxy of this LOD sharing every instanced buffer (no extra upload). It is skipped
 // in the main pass (count 0 around its draw) and drawn only in the shadow pass with the posed depth material.
 const pg=r3fProxy(geo,250)
 pg.setAttribute('aSwing',o.sw);pg.setAttribute('aBend',o.bd);pg.setAttribute('aMisc',o.mi)
 o.sh=new THREE.InstancedMesh(pg,M.sh,cap);o.sh.instanceMatrix=o.body.instanceMatrix;o.sh.frustumCulled=false;o.sh.count=0
 o.sh.castShadow=true;o.sh.customDepthMaterial=M.depth;o.sh.userData.n=0
 o.sh.onBeforeRender=r3fShB;o.sh.onAfterRender=r3fShA
 o.body.castShadow=false
 return o
}
function r3fShB(){this.userData.n=this.count;this.count=0}
function r3fShA(){this.count=this.userData.n}
// Low-poly shadow proxy by vertex clustering: vertices of the same bone (aPiv, aKnee) in the same grid cell merge
// (averaged), degenerate and duplicate triangles drop; the cell grows until at most maxT triangles remain.
function r3fProxy(src,maxT){
 const P=src.attributes.position.array,A=src.attributes.aPiv.array,Kn=src.attributes.aKnee.array,I=src.index.array
 const nv=P.length/3,bone=new Int32Array(nv),bm=new Map()
 let y0=Infinity,y1=-Infinity
 for(let v=0;v<nv;v++){
  const k=A[v*4]+','+A[v*4+1]+','+A[v*4+2]+','+A[v*4+3]+','+Kn[v*2]+','+Kn[v*2+1]
  let b=bm.get(k);if(b===undefined){b=bm.size;bm.set(k,b)}bone[v]=b
  const y=P[v*3+1];if(y<y0)y0=y;if(y>y1)y1=y
 }
 const cid=new Int32Array(nv)
 let cs=Math.max(.5,(y1-y0)/16),tri=null,nc=0
 for(let it=0;it<40;it++,cs*=1.15){
  const cm=new Map();nc=0
  for(let v=0;v<nv;v++){
   const k=((bone[v]*1024+(Math.floor(P[v*3]/cs)+512))*1024+(Math.floor(P[v*3+1]/cs)+512))*1024+(Math.floor(P[v*3+2]/cs)+512)
   let c=cm.get(k);if(c===undefined){c=nc++;cm.set(k,c)}cid[v]=c
  }
  const seen=new Set(),out=[]
  for(let t=0;t<I.length;t+=3){
   const a=cid[I[t]],b=cid[I[t+1]],c=cid[I[t+2]]
   if(a===b||b===c||a===c)continue
   const lo=Math.min(a,b,c),hi=Math.max(a,b,c),key=(lo*nc+(a+b+c-lo-hi))*nc+hi
   if(seen.has(key))continue
   seen.add(key);out.push(a,b,c)
  }
  tri=out
  if(out.length/3<=maxT)break
 }
 const sum=new Float32Array(nc*4),rep=new Int32Array(nc).fill(-1)
 for(let v=0;v<nv;v++){const c=cid[v];sum[c*4]+=P[v*3];sum[c*4+1]+=P[v*3+1];sum[c*4+2]+=P[v*3+2];sum[c*4+3]++;if(rep[c]<0)rep[c]=v}
 const remap=new Int32Array(nc).fill(-1),pos=[],nor=[],piv=[],kn=[],idx=[]
 for(let i=0;i<tri.length;i++){
  const c=tri[i]
  if(remap[c]<0){
   remap[c]=pos.length/3
   const w=sum[c*4+3],r=rep[c]
   pos.push(sum[c*4]/w,sum[c*4+1]/w,sum[c*4+2]/w);nor.push(0,1,0)
   piv.push(A[r*4],A[r*4+1],A[r*4+2],A[r*4+3]);kn.push(Kn[r*2],Kn[r*2+1])
  }
  idx.push(remap[c])
 }
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
 g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3))
 g.setAttribute('aPiv',new THREE.Float32BufferAttribute(piv,4))
 g.setAttribute('aKnee',new THREE.Float32BufferAttribute(kn,2))
 g.setIndex(idx)
 return g
}
// Each replacement switches both ordinary LODs and its elite together.
const r3fPixalKinds=r3fKinds
async function r3fLoadBaked(kind,lod){
 const res=await fetch('assets/enemies/'+kind+'-'+lod+'.ef')
 if(!res.ok)throw new Error('enemy asset HTTP '+res.status)
 const data=await res.arrayBuffer(),v=new DataView(data)
 if(data.byteLength<28||v.getUint32(0)!==0x45463031)throw new Error('enemy asset header')
 const count=v.getUint32(4,true),indices=v.getUint32(8,true),frames=v.getUint32(12,true)
 const idle=v.getUint32(16,true),width=v.getUint32(20,true),rows=v.getUint32(24,true)
 const colorOffset=28+2*indices,atlasOffset=colorOffset+3*count
 if(!count||!indices||indices%3||!frames||idle>=frames||!width||!rows||
    count*2*frames>width*rows||atlasOffset+width*rows*8!==data.byteLength)throw new Error('enemy asset layout')
 return {count,frames,idle,width,rows,atlas:new Uint16Array(data.slice(atlasOffset)),
  index:new Uint16Array(data,28,indices),color:new Uint8Array(data,colorOffset,3*count)}
}
// These attachments use the baked model's coordinates and share its draw call.
function r3fBakedBow(b){
 const x=9.8,y=33.2,z=-4.45,R=19,A=1.04
 r3fAdd(b,new THREE.TorusGeometry(R,.95,4,r3fLo?7:12,A*2),'#4a2a19',x-R,y,z,0,0,-A)
 r3fCyl(b,r3fC.red,1.25,1.25,4,x,y,z,0,0,0,6)
 const tipX=x-R+Math.cos(A)*R,dy=Math.sin(A)*R
 // The center of each half-string follows the nock. The tip stays pinned.
 for(const side of [-1,1]){
  const tipY=y+side*dy
  r3fBone(b,14,tipX,tipY,z,dy,0)
  r3fSeg(b,'#f8e9c8',tipX,tipY,z,-.5,y,z,.26,.26,.26,4,1,0)
 }
 r3fBone(b,86,-.5,y,z)
 r3fSeg(b,'#dec99a',-.5,y,z,17,y,z,.33,.33,.33,4,1,0)
 r3fCone(b,'#fff6d0',.85,2.8,18,y,z,0,0,-Math.PI/2,4)
 r3fBox(b,'#eee0bf',3,1.4,.45,1.5,y,z)
 r3fBone(b,0)
}
function r3fBakedKit(kind,def,lod,elite){
 const b=r3fBuf()
 r3fLo=lod===1
 if(kind==='archer')r3fBakedBow(b)
 if(elite){
  const mounted=kind==='rider',H=mounted?32:def.H,seat=mounted?36:0
  r3fVar='e'
  r3fElite(b,{H,sh:seat+H*.76,wst:seat+H*.57,sw:H*.17,rw:H*.098,rc:H*.14},def.H,{bx:-H*.095,banner:.18})
  r3fVar='n'
 }
 r3fLo=false
 return b
}
function r3fBakeTexture(baked,kind){
 const {count,frames,idle,width,rows,atlas}=baked
 const action=kind==='archer'?1:kind==='rider'?-1:0
 const texture=new THREE.DataTexture(atlas,width,rows,THREE.RGBAFormat,THREE.HalfFloatType)
 texture.needsUpdate=true
 return {texture,action,layout:new THREE.Vector4(count,frames-(action>0?3:action<0?1:0),idle,width)}
}
function r3fInstallBaked(K,lod,baked,material){
 const D=K.L[lod],elite=lod===2
 const {count,atlas,index,color,idle}=baked
 const kit=r3fBakedKit(K.name,K.def,lod,elite),size=count+kit.p.length/3
 const geo=new THREE.BufferGeometry()
 const ids=new Float32Array(size)
 const pos=new Float32Array(size*3),nor=new Float32Array(size*3),colors=new Float32Array(size*3)
 const piv=new Float32Array(size*4),knee=new Float32Array(size*2)
 const tint=new THREE.Color()
 for(let i=0;i<count;i++){
  ids[i]=i
  const j=i*3
  tint.setRGB(color[j]/255,color[j+1]/255,color[j+2]/255)
  if(elite){
   const k=(idle*count+i)*8
   const x=THREE.DataUtils.fromHalfFloat(atlas[k]),y=THREE.DataUtils.fromHalfFloat(atlas[k+1])
   // Keep the face and mount readable, while moving cloth toward purple.
   const H=K.def.H
   if(K.name==='rider'?y>H*.63&&y<H*.9&&x<9:y>H*.24&&y<H*.84){
    const light=.55+tint.r*.6+tint.g*.6+tint.b*.3
    tint.lerp(r3fCol.set('#814a94').multiplyScalar(light),.7)
   }
  }
  tint.toArray(colors,j)
 }
 ids.fill(-1,count)
 pos.set(kit.p,count*3);nor.set(kit.n,count*3);colors.set(elite?kit.c2:kit.c,count*3)
 piv.set(kit.a,count*4);knee.set(kit.k,count*2)
 const combined=new Uint16Array(index.length+kit.i.length)
 combined.set(index)
 for(let i=0;i<kit.i.length;i++)combined[index.length+i]=kit.i[i]+count
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3))
 geo.setAttribute('normal',new THREE.BufferAttribute(nor,3))
 geo.setAttribute('color',new THREE.BufferAttribute(colors,3))
 geo.setAttribute('aVertex',new THREE.BufferAttribute(ids,1))
 geo.setAttribute('aPiv',new THREE.BufferAttribute(piv,4))
 geo.setAttribute('aKnee',new THREE.BufferAttribute(knee,2))
 geo.setAttribute('aMisc',D.mi)
 geo.setAttribute('aSwing',D.sw);geo.setAttribute('aBend',D.bd)
 D.pose=new THREE.InstancedBufferAttribute(new Float32Array(D.cap*2),2).setUsage(THREE.DynamicDrawUsage)
 geo.setAttribute('aPose',D.pose)
 geo.setIndex(new THREE.BufferAttribute(combined,1))
 const previous=D.geo
 D.body.geometry=D.ink.geometry=D.geo=geo
 D.body.material=material.mat;D.ink.material=material.ink
 D.tris=combined.length/3;D.verts=size
 // Preserve the instance attributes shared with the procedural shadow proxy.
 for(const name of ['aSwing','aBend','aMisc'])previous.deleteAttribute(name)
 previous.dispose()
 r3fLast.t=-1
}
async function r3fEnablePixal(){
 await Promise.all(r3fPixalKinds.map(async kind=>{
  try{
   const [hi,lo]=await Promise.all(['hi','lo'].map(lod=>r3fLoadBaked(kind,lod)))
   if([hi,lo].some(asset=>asset.frames!==(kind==='archer'?19:kind==='rider'?17:16)))throw new Error('enemy pose count')
   const K=r3fK[kind],high=r3fMats(r3fBakeTexture(hi,kind))
   r3fInstallBaked(K,0,hi,high)
   r3fInstallBaked(K,1,lo,r3fMats(r3fBakeTexture(lo,kind)))
   r3fInstallBaked(K,2,hi,high)
  }catch(err){console.warn('Enemy models: retaining procedural '+kind,err)}
 }))
}
function r3fInit(){
 if(r3fInited)return
 r3fInited=true
 r3fGroup=new THREE.Group();r3fGroup.name='r3foes'
 const M=r3fMats()
 for(let i=0;i<r3fKinds.length;i++){
  const name=r3fKinds[i]
  r3fVar='n';r3fLo=false;const def=r3fModels[name]()
  r3fLo=true;const dlo=r3fModels[name]()
  r3fVar='e';r3fLo=false;const del=r3fModels[name]()
  r3fVar='n'
  const K={name,def,L:[r3fLod(r3fBuild(def.b),M,r3fCap),r3fLod(r3fBuild(dlo.b),M,r3fCap),r3fLod(r3fBuild(del.b),M,96)],
   baseR:{bandit:18,scout:14,guard:24,archer:16,rider:17,warden:26,thief:16}[name],s:def.s||1}
  def.b=dlo.b=del.b=null
  for(const l of K.L)r3fGroup.add(l.ink,l.body,l.sh)
  r3fK[name]=K
 }
 // billboard aura (additive), soft ground blob, stun stars, ink splashes
 const glowMat=r3Glow('#ffffff',1),tex=glowMat.map
 const ag=new THREE.PlaneGeometry(1,1)
 r3fAura=r3fMakeMesh(ag,new THREE.MeshBasicMaterial({map:tex,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false}),120)
 r3fAura.renderOrder=3
 const bgm=new THREE.PlaneGeometry(1,1);bgm.rotateX(-Math.PI/2)
 r3fBlob=r3fMakeMesh(bgm,new THREE.MeshBasicMaterial({map:tex,color:0x000000,transparent:true,opacity:.5,depthWrite:false,fog:true,polygonOffset:true,polygonOffsetFactor:-2}),r3fCap*2)
 r3fBlob.renderOrder=2
 const sg=new THREE.OctahedronGeometry(2.2,0)
 r3fStars=r3fMakeMesh(sg,new THREE.MeshBasicMaterial({color:0xfff1a0,fog:false}),360)
 // splash: soft blot = 3 overlapping soft ellipses (6 lobes), uses the glow falloff texture
 const spg=new THREE.BufferGeometry(),sp=[],su=[],sn=[]
 for(let k=0;k<3;k++){
  const a=k*1.047+.3,ca=Math.cos(a),sa=Math.sin(a),ex=1,ez=.55+k*.08
  for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
   const lx=u*ex,lz=v*ez;sp.push(lx*ca-lz*sa,0,lx*sa+lz*ca);su.push(u*.5+.5,v*.5+.5);sn.push(0,1,0)
  }
 }
 spg.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));spg.setAttribute('uv',new THREE.Float32BufferAttribute(su,2));spg.setAttribute('normal',new THREE.Float32BufferAttribute(sn,3))
 r3fSplat=r3fMakeMesh(spg,new THREE.MeshBasicMaterial({map:tex,color:0x0c1114,transparent:true,opacity:.4,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3}),48)
 r3fSplat.renderOrder=2
 const dg=new THREE.PlaneGeometry(1,1)
 r3fDust=r3fMakeMesh(dg,new THREE.MeshBasicMaterial({map:tex,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false}),150)
 r3fDust.renderOrder=3
 r3fGroup.add(r3fBlob,r3fSplat,r3fAura,r3fStars,r3fDust)
 r3fFx.push(r3fAura,r3fBlob,r3fStars,r3fSplat,r3fDust)
 for(const m of r3fFx)m.userData.n=0
 for(let i=0;i<r3fCap;i++)r3fPool.push({})
 for(let i=0;i<96;i++)r3fCorpses.push({on:false,K:null,x:0,y:0,ang:0,t:0,s:1,seed:0,r:1,sp:0,col:0})
 if(location.protocol!=='file:'&&new URLSearchParams(location.search).get('enemyModels')!=='classic')r3fEnablePixal()
}
function r3fRelease(){for(const s of r3fActive){s.e=null;r3fPool.push(s)}r3fActive.length=0;r3fSlots.clear();r3fLast.t=-1}
const r3fPhaseWrap=a=>{a%=Math.PI*2;return a>Math.PI?a-Math.PI*2:a<-Math.PI?a+Math.PI*2:a}

// ---------- per frame ----------
// Writes one figure into slot n of kind K, LOD li. Pose: 4 swings, 4 bends; misc: elite, variant, phase, draw.
function r3fEmit(K,li,x,y,z,yaw,lean,roll,sc,s0,s1,s2,s3,b0,b1,b2,b3,cr,cg,cb,sy,el,va,ph,dr,cycle=0,movement=0){
 const D=K.L[el?2:li],n=D.n;if(n>=D.cap)return false
 r3fV.set(x,y,z);r3fS.set(sc,sc*(sy||1),sc)
 r3fQ.setFromEuler(r3fE.set(roll,yaw,-lean,'YZX'))
 r3fMb.compose(r3fV,r3fQ,r3fS)
 D.body.setMatrixAt(n,r3fMb)
 const j=n*4,sw=D.sw.array,bd=D.bd.array,mi=D.mi.array
 sw[j]=s0;sw[j+1]=s1;sw[j+2]=s2;sw[j+3]=s3
 bd[j]=b0;bd[j+1]=b1;bd[j+2]=b2;bd[j+3]=b3
 if(D.pose){D.pose.array[n*2]=cycle;D.pose.array[n*2+1]=movement}
 mi[j]=el?1:0;mi[j+1]=va;mi[j+2]=ph;mi[j+3]=dr
 const ca=D.body.instanceColor.array,k=n*3
 ca[k]=cr;ca[k+1]=cg;ca[k+2]=cb
 D.n=n+1
 return true
}
function r3fPush(mesh,m,r,g,b){
 const n=mesh.count;if(n>=mesh.instanceMatrix.count)return -1
 mesh.setMatrixAt(n,m)
 const a=mesh.instanceColor.array;a[n*3]=r;a[n*3+1]=g;a[n*3+2]=b
 mesh.count=n+1
 return n
}
function r3fFlush(attr,n){attr.updateRange.offset=0;attr.updateRange.count=n*attr.itemSize;attr.needsUpdate=true}
function r3fFrameFn(dt,t){
 r3fFrame++
 r3fUni.uTime.value=t
 const q=r3Gfx.quality,shadows=r3Gfx.shadows&&q!=='low'
 for(const k of r3fKinds){const K=r3fK[k];for(let i=0;i<3;i++){const D=K.L[i];D.n=0;D.sh.castShadow=shadows&&(i!==1||q==='high')}}
 r3fAura.count=0;r3fDust.count=0;r3fBlob.count=0;r3fStars.count=0;r3fSplat.count=0
 const tilt=-r3Cam.pitch
 const px=p?p.x:0,py=p?p.y:0
 const lim=Math.max(W,H)*1.15,cx=r3Cam.x,cy=r3Cam.y
 // LOD: high = hi on screen, lo off screen; medium = hi near the hero only; low = lo everywhere
 const lodX=q==='high'?W*.34:q==='medium'?W*.22:-1,lodY=q==='high'?H*.45:q==='medium'?H*.3:-1
 // crowd: beyond r3fCrowdN foes only the r3fCrowdHi nearest ordinary foes (and every elite) may use 'hi'
 const cut=lodX>=0&&foes.length>r3fCrowdN?r3fNearCut(px,py,r3fCrowdHi):Infinity
 let live=0,seen=0
 for(let i=0;i<foes.length;i++){
  const e=foes[i]
  if(e.boss||e.kind==='rival'||e.dead)continue
  let K=r3fK[e.kind];if(!K)K=r3fK.bandit
  let s=r3fSlots.get(e)
  if(!s){
   s=r3fPool.pop()||{}
   s.x=e.x;s.y=e.y;s.t0=t;s.ph=e.seed*5;s.sp=0;s.ang=NaN;s.fr=0;s.fl=-9;s.lh=0
   r3fSlots.set(e,s);r3fActive.push(s)
  }
  s.fr=r3fFrame;s.e=e;s.K=K;seen++
  const mx=e.x-s.x,my=e.y-s.y
  let moved=Math.sqrt(mx*mx+my*my)
  s.x=e.x;s.y=e.y
  if(dt>0){
   if(moved>e.speed*dt*3+6)moved=0
   const v=moved/dt
   s.sp+=(v-s.sp)*Math.min(1,dt*9)
   s.ph+=moved*6.2832/K.def.cyc
  }
  // visibility cull (cheap): far off-screen foes are not drawn
  const ox=e.x-cx,oy=e.y-cy
  if(Math.abs(ox)>lim||Math.abs(oy)>lim){continue}
  const li=lodX<0||(Math.abs(ox)>lodX||Math.abs(oy)>lodY)||(!e.elite&&(e.x-px)*(e.x-px)+(e.y-py)*(e.y-py)>cut)?1:0
  // facing
  let fx,fy
  if(e.lane){fx=e.lane.dx;fy=e.lane.dy}
  else if(e.kind==='thief'){fx=moved>1?mx:e.x-px;fy=moved>1?my:e.y-py}
  else{fx=px-e.x;fy=py-e.y}
  const ta=-Math.atan2(fy,fx)
  if(s.ang!==s.ang)s.ang=ta
  else if(dt>0&&e.stun<=0){s.ang+=r3fPhaseWrap(ta-s.ang)*Math.min(1,dt*11)}
  const def=K.def,age=t-s.t0;let sc=e.r/K.baseR*K.s
  const mv=Math.min(1,s.sp/(def.cyc*1.4))
  const w=Math.sin(s.ph),wc=Math.cos(s.ph),sd=e.seed%1
  // spawn rise out of the mist
  let rise=0,sy=1+(((e.seed*7.3)%1)-.5)*.1
  if(age<.7+sd*.3){const q2=Math.max(0,Math.min(1,(age-sd*.3)/.7)),ease=1-(1-q2)*(1-q2);rise=-(1-ease)*def.H*sc;sy*=.7+.3*ease}
  let bob=Math.abs(w)*def.bob*mv*sc+Math.sin(t*2.6+e.seed*7)*.5*sc*(1-mv)
  if(def.gallop)bob=Math.abs(Math.sin(s.ph*.5+.6))*def.bob*mv*sc
  let lean=def.lean*Math.min(1,s.sp/(e.speed*.8+10))*(e.kind==='thief'?-.6:1)
  let roll=Math.sin(s.ph*.5)*.07*mv+Math.sin(t*1.7+e.seed*3)*.02
  if(e.hit>s.lh+.001)s.fl=t
  s.lh=e.hit>0?e.hit:0
  const hit=t-s.fl<.07
  if(e.stun>0){roll+=.22*Math.sin(t*7+e.seed)+.18;lean-=.1}
  if(hit){lean-=.18;sy*=.77;sc*=1.1}
  let s0,s1,s2,s3,b0,b1,b2,b3,dr=0
  if(def.gallop){
   const A=def.amp*mv,P=s.ph,k=mv
   const fl=P+3.14,fr=P+3.77,hl=P,hr=P+.75
   s0=Math.sin(fl)*A;s1=Math.sin(fr)*A;s2=Math.sin(hl)*A*.9;s3=Math.sin(hr)*A*.9
   b0=-(.05+1.2*Math.max(0,Math.cos(fl))*k);b1=-(.05+1.2*Math.max(0,Math.cos(fr))*k)
   b2=.04+1*Math.max(0,Math.cos(hl))*k;b3=.04+1*Math.max(0,Math.cos(hr))*k
   lean+=Math.sin(s.ph)*.06*mv
  }else{
   const a=w*def.amp*mv,kb=def.kb||.1,arm=def.arm||.4,br=Math.sin(t*2.2+e.seed*5)*.04
   s0=a;s1=-a
   b0=-(kb*.5+.9*Math.max(0,wc)*mv);b1=-(kb*.5+.9*Math.max(0,-wc)*mv)
   s2=-a*arm+br;s3=a*arm-br
   b2=.25+.2*Math.max(0,-w)*mv;b3=.25+.2*Math.max(0,w)*mv
   if(kb>.2){s0+=kb*.4;s1+=kb*.4;b0-=kb*.8;b1-=kb*.8}
   if(e.kind==='archer'){
    const d2=(px-e.x)**2+(py-e.y)**2
    if(e.cd<.7&&e.stun<=0&&d2<560**2)dr=6*Math.min(1,1-e.cd/.7)
    const release=time-(e.arrowAt??-Infinity)
    if(K.L[e.elite?2:li].pose&&release>=0&&release<.24)dr=-Math.max(.001,1-release/.24)
   }
  }
  // colour: variation, frost, hit flash
  let cr,cg,cb
  const v=.92+sd*.16
  cr=cg=cb=v
  if(e.slow>0){cr*=.55;cg*=.85;cb*=1.45}
  if(hit){cr=cg=cb=1.8}
  if(!r3fEmit(K,li,e.x,rise+bob*.35,e.y,s.ang,lean,roll,sc,s0,s1,s2,s3,b0,b1,b2,b3,cr,cg,cb,sy,e.elite,((e.seed*3.7)%1)>.5?1:0,e.seed*2.1,dr,s.ph/(Math.PI*2),mv))continue
  live++
  const cyH=def.H*sc
  // soft blob shadow
  r3fV.set(e.x,1.4,e.y);r3fS.set(e.r*(def.gallop?3.6:2.7),1,e.r*(def.gallop?2.2:2.7));r3fQ.identity()
  r3fMo.compose(r3fV,r3fQ,r3fS);r3fPush(r3fBlob,r3fMo,1,1,1)
  // glow billboards: elite gold, thief gold
  if(e.elite||e.kind==='thief'){
   const pul=.75+.25*Math.sin(t*4+e.seed*5),sz=e.r*(e.kind==='thief'?5.0:3.4)
   r3fV.set(e.x,cyH*.55+rise,e.y+e.r*.3);r3fS.set(sz,sz,1)
   r3fQ.setFromEuler(r3fE.set(tilt,0,0,'XYZ'))
   r3fMo.compose(r3fV,r3fQ,r3fS)
   const f=(e.elite?.11:.34)*pul
   if(e.kind==='thief')r3fPush(r3fAura,r3fMo,f*1,f*.84,f*.42);else if(e.special&&e.special.color)r3fPush(r3fAura,r3fMo,f,f*.85,f*.45);else r3fPush(r3fAura,r3fMo,f,f*.82,f*.38)
  }
  // rider dust puffs trailing behind
  if(def.gallop&&mv>.25&&r3fDust.count<r3fDust.instanceMatrix.count-3){
   const dx=Math.cos(s.ang),dz=-Math.sin(s.ang)
   for(let j=0;j<3;j++){
    const q3=(t*1.8+j/3+e.seed)%1,d=e.r*(1.2+q3*2.4),sz=(10+q3*22)*sc
    r3fV.set(e.x-dx*d,3+q3*9,e.y-dz*d);r3fS.set(sz,sz,1);r3fQ.setFromEuler(r3fE.set(tilt,0,0,'XYZ'))
    r3fMo.compose(r3fV,r3fQ,r3fS);const f=.2*(1-q3)*mv;r3fPush(r3fDust,r3fMo,f*.9,f*.75,f*.5)
   }
  }
  // dazed stars
  if(e.stun>0){
   for(let j=0;j<3;j++){
    const a=t*6+j*2.094+e.seed
    r3fV.set(e.x+Math.cos(a)*e.r*.75,cyH+4*sc+Math.sin(a*2)*1.5+rise,e.y+Math.sin(a)*e.r*.45)
    r3fQ.setFromEuler(r3fE.set(a,a*1.3,0,'XYZ'));r3fS.set(sc,sc,sc)
    r3fMo.compose(r3fV,r3fQ,r3fS);r3fPush(r3fStars,r3fMo,1,1,1)
   }
  }
 }
 // foes that were not seen this frame: died (hp<=0) or despawned
 if(r3fSlots.size>seen){
  for(let j=r3fActive.length-1;j>=0;j--){
   const s=r3fActive[j],e=s.e
   if(s.fr===r3fFrame)continue
   if(foes.indexOf(e)>=0&&!e.dead)continue
   r3fSlots.delete(e);r3fPool.push(s)
   r3fActive[j]=r3fActive[r3fActive.length-1];r3fActive.length--;s.e=null
   if(e.hp<=0&&!e.gone&&dt>=0&&!e.boss&&e.kind!=='rival'){
    const c=r3fCorpses[r3fCI++%r3fCorpses.length]
    c.on=true;c.K=s.K;c.x=e.x;c.y=e.y;c.ang=s.ang!==s.ang?0:s.ang;c.t=t;c.s=e.r/s.K.baseR*s.K.s;c.seed=e.seed;c.r=e.r
    c.cycle=s.ph/(Math.PI*2);c.sp=Math.min(1,s.sp/80);c.el=e.elite?1:0;c.side=(e.seed*13%1)>.5?1:-1;c.frost=e.slow>0?1:0
    c.k=(e.kx||0)+(e.ky||0)?Math.atan2(e.ky||0,e.kx||0):NaN
    c.li=Math.abs(e.x-cx)>lodX||Math.abs(e.y-cy)>lodY||lodX<0?1:0
   }
  }
 }
 // corpses and ink splashes
 for(let i=0;i<r3fCorpses.length;i++){
  const c=r3fCorpses[i];if(!c.on)continue
  const a=t-c.t
  if(a>.5){c.on=false;continue}
  const K=c.K
  if(r3fSplat.count<40){
   const grow=Math.min(1,a/.12),fade=a<.25?1:Math.max(0,1-(a-.25)/.25)
   const rs=Math.min(24,c.r*(c.el?1.5:1.15))*grow*(.4+.6*fade)
   if(rs>.1){
    r3fV.set(c.x,1.7+(i%5)*.02,c.y);r3fQ.setFromEuler(r3fE.set(0,c.seed*6,0,'XYZ'));r3fS.set(rs,1,rs)
    r3fMo.compose(r3fV,r3fQ,r3fS);r3fPush(r3fSplat,r3fMo,c.frost?.3:1,c.frost?.6:1,c.frost?.9:1)
   }
  }
  // topple in .18 s, dissolve by .45 s
  const f=Math.min(1,a/.18)
  const fall=(1-Math.pow(1-f,2))*1.55
  let sc=c.s,sink=0
  if(a>.18){const q2=Math.min(1,(a-.18)/.27);sink=-q2*K.def.H*sc*.3;sc*=Math.max(.01,1-q2*q2)}
  if(a>=.45)continue
  const col=a<.07?1.8:.6
  r3fEmit(K,c.li||0,c.x,sink+Math.sin(f*Math.PI)*3,c.y,c.ang,-fall,c.side*.25*f,sc,.5*f,-.4*f,-.8*f,.6*f,-.7*f,-.3*f,.6*f,.4*f,col,col,col*(c.frost?1.4:1),1,c.el,0,c.seed,0,c.cycle,c.sp*(1-f))
 }
 // Paused (no sim step, same clock, camera and LOD counts as last frame): the buffers hold the same data, upload nothing.
 let still=dt<=0&&t===r3fLast.t&&cx===r3fLast.cx&&cy===r3fLast.cy&&q===r3fLast.q&&foes.length===r3fLast.nf
 r3fLast.t=t;r3fLast.cx=cx;r3fLast.cy=cy;r3fLast.q=q;r3fLast.nf=foes.length
 for(let k=0;k<r3fKinds.length;k++){
  const L=r3fK[r3fKinds[k]].L
  for(let i=0;i<3;i++){
   const D=L[i],n=D.n
   if(n!==D.body.count)still=false
   D.body.count=D.ink.count=D.sh.count=n;D.body.visible=D.ink.visible=D.sh.visible=n>0
  }
 }
 for(let i=0;i<r3fFx.length;i++){const m=r3fFx[i];if(m.count!==m.userData.n)still=false;m.userData.n=m.count;m.visible=m.count>0}
 if(still)return
 for(let k=0;k<r3fKinds.length;k++){
  const L=r3fK[r3fKinds[k]].L
  for(let i=0;i<3;i++){
   const D=L[i],n=D.n
   if(n>0){r3fFlush(D.body.instanceMatrix,n);r3fFlush(D.body.instanceColor,n);r3fFlush(D.sw,n);r3fFlush(D.bd,n);r3fFlush(D.mi,n);if(D.pose)r3fFlush(D.pose,n)}
  }
 }
 for(let i=0;i<r3fFx.length;i++){const m=r3fFx[i];if(m.count){r3fFlush(m.instanceMatrix,m.count);r3fFlush(m.instanceColor,m.count)}}
}

r3Native.foes=true
r3Layer({name:'foes',order:30,
 init(scene){r3fInit()},
 begin(stage){
  r3fInit()
  const L=typeof r3wStageLook==='function'?r3wStageLook(stage,'foes',r3fStageLook):r3fStageLook[stage]||r3fStageLook[0]
  r3fUni.uRim.value.set(L.rim||'#ffd8b0').multiplyScalar(L.rimK==null?1:+L.rimK)
  r3fUni.uTint.value.set(L.tint||'#ffffff')
  r3fRelease()
  for(const c of r3fCorpses)c.on=false
  if(r3Root&&r3fGroup.parent!==r3Root)r3Root.add(r3fGroup)
  r3fGroup.visible=true
 },
 frame(dt,t){r3fFrameFn(dt,t)},
 end(){
  r3fRelease()
  for(const c of r3fCorpses)c.on=false
  if(r3fGroup){r3fGroup.visible=false;for(const k of r3fKinds)for(const D of r3fK[k].L){D.body.count=D.ink.count=D.sh.count=0;D.n=0}
   for(const m of [r3fAura,r3fBlob,r3fStars,r3fSplat,r3fDust])m.count=0}
 }
})
