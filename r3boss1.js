// r3boss1.js: Ember Warlord Chiyan "the Furnace Tiger" high-detail model (prefix r3b1).
// Registers r3Art.bosses.chiyan = {build(rig), pose(rig,T,t), update, fx, dispose} (BOSS CONTRACT, SPEC3D wave 6).
// Built on the r3bosses.js toon pipeline (rig.mat/cloth/lit/ink, vertex colours) so flash, stun, death and charge keep working.
// Parts: layered lamellar torso/skirt (real per-lame boxes with glowing seams between rows), tiger-face chest plate,
// stacked pauldrons with tiger-paw caps, horned tiger-jaw helm with a flame plume, braided beard, fur ruff, tattered
// cape layers and the great mace "Mountain-Breaker". Seam heat rises belly -> chest -> head/mace as r3bGL rises.
const r3b1Enabled=true
const r3b1K={m:null}
let r3b1Box=null,r3b1Cyl=null
function r3b1Init(){
 if(r3b1K.m)return
 r3b1K.m=new THREE.Matrix4();r3b1K.q=new THREE.Quaternion();r3b1K.q2=new THREE.Quaternion();r3b1K.e=new THREE.Euler()
 r3b1K.v=new THREE.Vector3();r3b1K.s=new THREE.Vector3();r3b1K.a=new THREE.Vector3();r3b1K.b=new THREE.Vector3();r3b1K.up=new THREE.Vector3(0,1,0)
 r3b1Box=new THREE.BoxGeometry(1,1,1)
 r3b1Cyl=new THREE.CylinderGeometry(1,1,1,18,1,false)
}
const r3b1R=i=>{const s=Math.sin(i*12.9898+7.13)*43758.5453;return s-Math.floor(s)}
// transformed copy of geo (YXZ euler so yaw is applied last); P (optional Matrix4) is a parent frame
function r3b1Put(L,geo,color,px=0,py=0,pz=0,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx,c2,P){
 const k=r3b1K
 k.e.set(rx,ry,rz,'YXZ');k.q.setFromEuler(k.e);k.m.compose(k.v.set(px,py,pz),k.q,k.s.set(sx,sy,sz))
 if(P)k.m.premultiply(P)
 const g=geo.index?geo.toNonIndexed():geo.clone()
 g.applyMatrix4(k.m)
 L.push({g,color,color2:c2})
}
// tapered rod from a to b (radii r0 at a, r1 at b), flat = thickness factor on local Z
function r3b1Seg(L,ax,ay,az,bx,by,bz,r0,r1,color,flat=1,seg=6,c2){
 const k=r3b1K
 k.a.set(bx-ax,by-ay,bz-az)
 const len=k.a.length()
 if(len<1e-4)return
 k.a.multiplyScalar(1/len)
 k.q.setFromUnitVectors(k.up,k.a)
 k.m.compose(k.v.set((ax+bx)/2,(ay+by)/2,(az+bz)/2),k.q,k.s.set(1,1,flat))
 const g=new THREE.CylinderGeometry(Math.max(.02,r1),Math.max(.02,r0),len,seg,1,false).toNonIndexed()
 g.applyMatrix4(k.m)
 L.push({g,color,color2:c2})
}
function r3b1Mat(x,y,z,rx,ry,rz,sx,sy,sz){
 const k=r3b1K,M=new THREE.Matrix4()
 k.e.set(rx||0,ry||0,rz||0,'YXZ');k.q.setFromEuler(k.e)
 return M.compose(new THREE.Vector3(x,y,z),k.q.clone(),new THREE.Vector3(sx===undefined?1:sx,sy===undefined?1:sy,sz===undefined?1:sz))
}
function r3b1Tone(c,f){return new THREE.Color(c).multiplyScalar(f)}
// A ring (or arc) of overlapping lamellar plates on an ellipse. a=0 is front (+Z).
function r3b1Ring(L,o){
 const n=o.n,a0=o.a0===undefined?0:o.a0,a1=o.a1===undefined?6.2832:o.a1,tilt=o.tilt===undefined?-.1:o.tilt
 for(let i=0;i<n;i++){
  const a=a0+(a1-a0)*(i+.5)/n
  if(o.gap){let d=a-Math.round(a/6.2832)*6.2832;if(Math.abs(d)<o.gap)continue}
  if(o.gapB){let d=a-Math.PI;d-=Math.round(d/6.2832)*6.2832;if(Math.abs(d)<o.gapB)continue}
  const s=Math.sin(a),c=Math.cos(a),yaw=Math.atan2(s/o.rx,c/o.rz)
  const w=Math.hypot(c*o.rx,s*o.rz)*(a1-a0)/n*(o.fill||.93)
  const j=.8+.4*r3b1R(i*3.1+o.y*7.7+(o.salt||0))
  const f=(i&1)?1:.9
  r3b1Put(L,r3b1Box,r3b1Tone(o.c,j*f),s*o.rx,o.y,c*o.rz,tilt,yaw,0,w,o.h,o.th||1.2,r3b1Tone(o.c2||o.c,j*f*(i&1?1:.92)))
 }
}
function r3b1Disc(L,color,x,y,z,rx,rz,h,c2,ry){r3b1Put(L,r3b1Cyl,color,x,y,z,0,ry||0,0,rx,h,rz,c2)}
// Lit mesh + ink shell whose normals are averaged over coincident vertices (hard-edged plates would split apart when inflated).
function r3b1Mesh(rig,L,parent,H){
 const g=r3bMerge(L),m=new THREE.Mesh(g,rig.mat)
 m.castShadow=true
 const g2=H?r3bMerge(H):g.clone(),p=g2.attributes.position.array,nr=new Float32Array(g2.attributes.normal.array),mp=new Map(),n=p.length/3
 const key=i=>Math.round(p[i*3]*20)+'_'+Math.round(p[i*3+1]*20)+'_'+Math.round(p[i*3+2]*20)
 for(let i=0;i<n;i++){const k=key(i);let a=mp.get(k);if(!a){a=[0,0,0];mp.set(k,a)};a[0]+=nr[i*3];a[1]+=nr[i*3+1];a[2]+=nr[i*3+2]}
 const o=new Float32Array(n*3)
 for(let i=0;i<n;i++){const a=mp.get(key(i)),l=Math.hypot(a[0],a[1],a[2])||1;o[i*3]=a[0]/l;o[i*3+1]=a[1]/l;o[i*3+2]=a[2]/l}
 g2.setAttribute('normal',new THREE.BufferAttribute(o,3))
 const shell=new THREE.Mesh(g2,rig.ink);shell.userData.shell=true;m.add(shell)
 parent.add(m)
 return m
}
function r3b1GlowMesh(rig,L,parent,mat){
 const m=new THREE.Mesh(r3bMerge(L),mat)
 parent.add(m);return m
}
function r3b1Horn(L,sx,col,tipCol,shr=0){
 const N=9
 let px=sx*9,py=3,pz=-2
 for(let i=1;i<=N;i++){
  const t=i/N,x=sx*(9+14*t),y=3+4*t+14*t*t,z=-2-12*Math.pow(t,1.5)
  const r0=Math.max(.05,3.3*(1-(i-1)/N)+.35-shr),r1=Math.max(.05,3.3*(1-i/N)+.3-shr)
  r3b1Seg(L,px,py,pz,x,y,z,r0,r1,i>N-3?tipCol:col,.55,6,i>N-3?col:undefined)
  px=x;py=y;pz=z
 }
}

function r3b1Build(rig){
 r3b1Init()
 rig.kind='chiyan'
 const C={iron:'#3a2220',ironLo:'#1c0f0e',ironHi:'#6a4640',black:'#120908',mail:'#262020',gamb:'#1a1210',cord:'#8a2b22',red:'#a82e22',deep:'#4a1412',
  brass:'#9a6a28',brassHi:'#d49a44',skin:'#8a5a3a',skinLo:'#5e3a28',fur:'#2c2224',bone:'#e8d3a8',seam:'#ff6a2a',seamHi:'#ffd08a',ember:'#ff8a4a'}
 rig.em=[.018,.008,.005];rig.pulseK=.04;rig.flashK=.07;rig.glowK=.9
 const mkSeam=()=>{const m=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});rig.mats.push(m);return m}
 const S=[mkSeam(),mkSeam(),mkSeam()]
 rig.b1={seam:S,t:0,flames:[],fa:1,slam:null,base:[.5,.5,.5]}
 // ---------------- legs + skirt ----------------
 rig.skirt=new THREE.Group();rig.body.add(rig.skirt)
 let L=[],G=[]
 for(const sx of [1,-1]){
  const X=sx*12
  r3b1Put(L,r3b1Box,C.black,X,.7,2,0,0,0,10,1.4,18)
  r3b1Put(L,r3b1Box,C.iron,X,4,1.5,0,0,0,9,6.4,15,C.ironLo)
  r3b1Put(L,new THREE.SphereGeometry(1,10,6),C.ironHi,X,4.4,9,0,0,0,4.6,3.6,5.2,C.iron)
  r3b1Seg(L,X,6.5,5,X,6.5,10,1.4,.6,C.brass,1,5)                       // toe plate
  r3b1Put(L,new THREE.CylinderGeometry(6,6.6,2,10),C.brass,X,7.6,0)  // ankle band
  r3b1Put(L,new THREE.CylinderGeometry(6.4,5.6,15,10),C.iron,X,15.5,.8,-.04,0,0,1,1,1.05,C.ironLo)
  r3b1Put(L,r3b1Box,C.ironHi,X,15.5,6.6,-.03,0,0,1.3,14,1.2)            // shin ridge
  for(const yy of [11,18])r3b1Put(L,new THREE.CylinderGeometry(6.35,6.35,1.3,10),C.brass,X,yy,.8,0,0,0,1,1,1.07)
  // knee cop: tiger paw with three claws
  r3b1Put(L,new THREE.SphereGeometry(1,10,8),C.iron,X,23,4.2,0,0,0,5.8,5,4.6,C.ironLo)
  for(let c=-1;c<=1;c++)r3b1Seg(L,X+c*2.2,24.5,7.5,X+c*2.6,21.6,11.6,1.0,.12,C.bone,1,4)
  r3b1Put(L,new THREE.CylinderGeometry(7.4,7.8,6,10),C.gamb,X,26,0)
  r3b1Put(L,new THREE.CylinderGeometry(9,8.2,10,10),C.gamb,X,32,0)
 }
 // inner mail/gambeson skirt core
 r3b1Put(L,new THREE.CylinderGeometry(1,1,17,18,1,true),C.mail,0,31,0,0,0,0,18.5,1,14.2)
 const rows=[[35.5,20.5,'#3a2220'],[30.2,22.6,'#442724'],[24.9,24.8,'#3a2220']]
 for(const [y,rx,c] of rows)r3b1Ring(L,{n:22,y,rx,rz:rx*.8,h:4.4,fill:.92,tilt:-.14,c:c,c2:'#6a4640',gap:.34,gapB:.22,salt:y})
 for(const [y,rx] of rows){
  r3b1Put(L,r3b1Cyl,C.cord,0,y+.9,0,0,0,0,rx+.55,.8,rx*.8+.55)
  r3b1Put(G,r3b1Cyl,C.seam,0,y-2.8,0,0,0,0,rx-.2,1.7,rx*.8-.2,C.seamHi)
 }
 // front apron tasset with rivets, brass trim
 r3b1Put(L,r3b1Box,C.iron,0,29,20.5,.08,0,0,12,17,1.5,C.ironLo)
 r3b1Put(L,r3b1Box,C.brass,0,20.7,21.4,.08,0,0,12.8,1.3,.9)
 r3b1Put(L,r3b1Box,C.brass,-6.2,29,21.4,.08,0,0,.9,17,.9);r3b1Put(L,r3b1Box,C.brass,6.2,29,21.4,.08,0,0,.9,17,.9)
 for(let i=0;i<6;i++)r3b1Put(L,new THREE.SphereGeometry(.65,5,4),C.brassHi,(i%2?3.2:-3.2),22.6+Math.floor(i/2)*4.6,21.6)
 {const H=[]
  r3b1Put(H,new THREE.CylinderGeometry(1,1.12,17,16),C.iron,0,31,0,0,0,0,19.5,1,15.5)
  for(const sx of [1,-1]){r3b1Put(H,new THREE.CylinderGeometry(4.8,5.2,19,10),C.iron,sx*12,12,1);r3b1Put(H,new THREE.SphereGeometry(1,8,6),C.iron,sx*12,4,5,0,0,0,3.4,3,6)}
  r3b1Mesh(rig,L,rig.skirt,H)}
 r3b1GlowMesh(rig,G,rig.skirt,S[0])
 // ---------------- torso ----------------
 L=[];G=[]
 const pts=[0,-12,13.5,-12,15.5,-4,17.5,12,17,22,11.5,28,0,28]
 r3b1Put(L,r3bLathe(pts,18),C.mail,0,0,0,0,0,0,1,1,.72)
 const trow=[[-1.4,14.6,15.4],[3.4,15.6,16.2],[8.2,16.5,17],[13,17.1,17.4],[17.8,17,17],[22.6,15.6,15.6]]
 let ti=0
 for(const [y,rx] of trow){
  r3b1Ring(L,{n:19,y,rx,rz:rx*.72,h:3.9,fill:.93,tilt:-.1,c:ti&1?'#3c2321':'#352020',c2:'#70483f',salt:y+3})
  r3b1Put(L,r3b1Cyl,C.cord,0,y+.7,0,0,0,0,rx+.5,.55,rx*.72+.5)
  r3b1Put(G,r3b1Cyl,C.seam,0,y-2.4,0,0,0,0,rx-.2,1.5,rx*.72-.2,C.seamHi)
  ti++
 }
 // war belt + sun buckle
 r3b1Put(L,r3b1Cyl,'#24120e',0,-7.5,0,0,0,0,15.8,8.4,11.9,'#110806')
 for(const sx of [-1,1,-.5,.5,1.5,-1.5])r3b1Put(L,r3b1Box,C.brass,Math.sin(sx*.55)*15.9,-7.5,Math.cos(sx*.55)*11.9,0,Math.atan2(Math.sin(sx*.55)/15.9,Math.cos(sx*.55)/11.9),0,3.2,6.4,.9)
 r3b1Put(L,new THREE.CylinderGeometry(1,1,1.4,16),C.brassHi,0,-7.5,12.4,1.5708,0,0,6.2,1,6.2,C.brass)
 r3b1Put(L,new THREE.TorusGeometry(1,.14,5,16),C.brass,0,-7.5,13.1,0,0,0,6.3,6.3,1)
 for(let i=0;i<10;i++){const a=i/10*6.2832;r3b1Seg(L,Math.cos(a)*6.4,-7.5+Math.sin(a)*6.4,12.8,Math.cos(a)*8.6,-7.5+Math.sin(a)*8.6,12.8,.9,.1,C.brassHi,.6,4)}
 r3b1Put(G,new THREE.SphereGeometry(1,8,6),C.seamHi,0,-7.5,13.4,0,0,0,2.6,2.6,1.2)
 // tiger-face boss plate
 const PZ=14
 r3b1Put(L,r3b1Cyl,C.ironLo,0,13,PZ-1.2,1.5708,0,0,8.8,2.6,8.2,C.ironLo)
 r3b1Put(L,new THREE.TorusGeometry(1,.1,5,18),C.brass,0,13,PZ+.2,0,0,0,8.8,8.2,1)
 r3b1Put(L,new THREE.SphereGeometry(1,10,6),C.iron,0,13.2,PZ+.2,0,0,0,7.4,6.8,1.7,C.ironHi)       // muzzle swell
 for(const sx of [1,-1]){
  r3b1Seg(L,sx*1.2,16.6,PZ+1.4,sx*7.2,18.8,PZ+.9,1.0,.7,C.ironHi,1,5)     // brow
  r3b1Put(L,new THREE.ConeGeometry(2.1,3.6,4),C.iron,sx*6.5,21.4,PZ,0,.78,0,1,1,.6)  // ear
  r3b1Put(L,new THREE.TorusGeometry(1,.16,4,12),C.brass,sx*7,11,PZ+.9,0,0,0,2.7,2.7,1)  // cheek spirals
  r3b1Put(L,new THREE.TorusGeometry(1,.16,4,12),C.brass,sx*7,11,PZ+.9,0,0,0,1.5,1.5,1)
  r3b1Put(L,new THREE.ConeGeometry(.65,3.8,4),C.bone,sx*2.6,9.6,PZ+1.5,3.14,0,0)   // fangs
  r3b1Put(L,new THREE.ConeGeometry(.5,2.8,4),C.bone,sx*2.9,6.7,PZ+1.4,0,0,0)
  r3b1Seg(G,sx*1.8,15.1,PZ+1.9,sx*5.6,16.5,PZ+1.7,.75,.5,C.seamHi,1,4)    // eyes
 }
 r3b1Put(L,r3b1Box,C.ironHi,0,12,PZ+2.8,0,0,0,2.2,4.8,1.6)            // flat nose
 r3b1Put(G,r3b1Box,C.seam,0,7.9,PZ+1.7,0,0,0,7.4,1.2,.5,C.seamHi)       // furnace mouth
 // spine / back ridge
 for(let i=0;i<5;i++)r3b1Put(L,new THREE.ConeGeometry(1.5-i*.12,5,4),C.iron,0,2+i*4.8,-13.3-(i==2?.6:0),-1.7,0,.79)
 // gorget + fur ruff
 r3b1Put(L,new THREE.CylinderGeometry(9.4,11.5,5.5,14),C.iron,0,28.4,1,0,0,0,1,1,.95,C.ironLo)
 for(let i=0;i<30;i++){
  const a=i/30*6.2832,rx=12.6,rz=10.2,s=Math.sin(a),c=Math.cos(a),j=r3b1R(i*1.7)
  r3b1Put(L,r3b1Box,r3b1Tone(C.fur,.7+.9*j),s*rx,30.3+j*1.2,1.5+c*rz,-.62,Math.atan2(s/rx,c/rz),0,3.4,7+j*2.5,.8,r3b1Tone(C.fur,.5))
 }
 // pauldrons: five stacked shells + tiger paw cap
 for(const sx of [1,-1]){
  const base=new THREE.Vector3(sx*23,22,0)
  for(let k=0;k<5;k++){
   const r=9.3+1.5*k
   const P=r3b1Mat(base.x+sx*1.2*k,base.y+8.5-3.7*k,0,0,0,-sx*(.32+.09*k),1.12,.66,1.18)
   r3b1Put(L,new THREE.SphereGeometry(r,12,5,0,6.2832,0,1.3),k&1?'#3a2220':'#2c1a18',0,0,0,0,0,0,1,1,1,C.ironHi,P)
   if(k%2===0)r3b1Put(L,new THREE.TorusGeometry(r*.96,.16*r*.5,4,16),k===0?C.brassHi:C.brass,0,r*.27,0,1.5708,0,0,1,1,1,undefined,P)
   if(k>0)r3b1Put(G,new THREE.TorusGeometry(r*.94,.05*r,3,16),C.seam,0,r*.2,0,1.5708,0,0,1,1,1,undefined,P)
  }
  r3b1Put(L,new THREE.SphereGeometry(5.6,10,6),C.iron,sx*21.2,32.6,0,0,0,0,1.15,.75,1.1,C.ironHi)
  r3b1Put(L,new THREE.TorusGeometry(5.4,.55,4,12),C.brass,sx*21.2,31.6,0,1.5708,0,0,1.1,1.05,1)
  for(let c=-1;c<=1;c++){
   const bx=sx*(19.6+c*c*.8),bz=c*2.8,tx=sx*(23.4+1.8*c*c),tz=c*5
   r3b1Seg(L,bx,33.4,bz,bx+(tx-bx)*.7,41.5,bz+(tz-bz)*.7,1.5,.7,C.ironLo,1,5,C.iron)
   r3b1Seg(G,bx+(tx-bx)*.7,41.5,bz+(tz-bz)*.7,tx,44.8,tz,.7,.08,C.ember,1,4,C.seamHi)
  }
  // upper-chest flame-cloud relief strips
  r3b1Put(L,r3b1Box,C.brass,sx*13.2,25.8,5.4,0,0,0,7,1,1.2)
 }
 rig.chest.position.y=50
 {const H=[]
  r3b1Put(H,r3bLathe([0,-11,12,-11,14.5,-4,16,12,15.5,22,10,28,0,28],14),C.iron,0,0,0,0,0,0,1,1,.72)
  for(const sx of [1,-1]){r3b1Put(H,new THREE.SphereGeometry(1,10,6),C.iron,sx*23,19,0,0,0,0,10,7,9.5);r3b1Put(H,new THREE.SphereGeometry(1,8,6),C.iron,sx*17,27,0,0,0,0,5,3.5,5)}
  rig.torso=r3b1Mesh(rig,L,rig.chest,H)}
 r3b1GlowMesh(rig,G,rig.chest,S[1])
 // ---------------- head ----------------
 L=[];G=[]
 rig.head.position.set(0,33,5)
 r3b1Put(L,new THREE.SphereGeometry(10.3,16,8,0,6.2832,0,1.78),C.iron,0,.8,-.6,0,0,0,1,1,1.04,C.ironHi)
 const KF0=r3Art.kit&&r3Art.kit.version>=3&&r3Art.kit.headKit
 // brim ring: open at the front with the kit face (it ran across his eyes and nose; wave 8 fix)
 r3b1Put(L,KF0?new THREE.TorusGeometry(10.2,.55,4,14,Math.PI*2-2.1).rotateZ(Math.PI/2+1.05):new THREE.TorusGeometry(10.2,.55,4,18),C.brass,0,-1.9,-.3,1.5708,0,0,1,1,1.03)
 // lower face: wave 8 = a painted kit face (bronze skin, sharp eyes, thick brows, fierce, full beard, cheek scar) set in
 // the helm; without kit v3 the old scorched-bronze block face
 const KF=r3Art.kit&&r3Art.kit.version>=3&&r3Art.kit.headKit
 if(KF){
  const K=r3Art.kit,FS=K.set({lod:'run',rim:'#ff9a50',rimStrength:.45,rimPower:2.6})
  const hk=K.headKit({set:FS,lod:'run',sex:'m',age:.5,build:1,skin:K.skinTones?K.skinTones.bronze:'#bf845c',eye:'sharp',eyeSize:.95,iris:'#3a1c0c',
   browStyle:'thick',brow:'#1e120c',browThick:1.25,expr:'fierce',beard:'full',beardColor:'#2a1a12',stubble:.7,scar:'cheek',lip:'#7a4030',
   jaw:1.08,chin:1.15,cheek:1.12,seed:12})
  hk.group.scale.setScalar(1.6);hk.group.position.set(0,-8.1,4.3);rig.head.add(hk.group)
  rig.b1.S=FS;rig.b1.hk=hk
 }else{
 r3b1Put(L,new THREE.SphereGeometry(1,12,8),C.skin,0,-3.6,2.4,0,0,0,7.4,6.6,8,C.skinLo)
 r3b1Put(L,r3b1Box,C.skin,0,-7.6,5.4,.12,0,0,10.6,3.6,6.5,C.skinLo)
 r3b1Put(L,r3b1Box,C.skinLo,0,-6.4,8.7,0,0,0,5,.55,.5)
 r3b1Put(L,r3b1Box,C.skin,0,-3,10.3,.18,0,0,2,4.6,3,C.skinLo)
 }
 for(const sx of [1,-1]){
  if(!KF)r3b1Put(L,new THREE.SphereGeometry(1.6,6,5),C.skin,sx*4.6,-3.4,8,0,0,0,1,.8,.8)                  // cheekbone
  r3b1Put(L,r3b1Box,C.iron,sx*9.4,-3,.5,0,0,sx*.1,1.6,9,9.5,C.ironLo)                              // cheek guard
  r3b1Put(L,r3b1Box,C.brass,sx*10.3,-3,.5,0,0,0,.5,9.3,9.8)
  r3b1Put(L,new THREE.SphereGeometry(.8,5,4),C.brassHi,sx*10.5,-1,3.6)
 }
 // tiger upper-jaw brow plate with two fangs, angled brows
 // wave 8 fix: plate and bar sit above the painted brows and behind the face plane, so the eyes read from 0 to 35 deg
 r3b1Put(L,r3b1Box,C.iron,0,KF?4.6:2,KF?7.2:8.4,.22,0,0,17,KF?3:3.4,4.2,C.ironLo)
 r3b1Put(L,r3b1Box,C.brass,0,KF?3.3:.5,KF?9.2:10.4,.22,0,0,17.5,.9,.7)
 for(const sx of [1,-1]){
  r3b1Put(L,r3b1Box,C.ironLo,sx*4.9,KF?4.4:2.9,KF?8.9:10,.1,0,-sx*.3,8,1.8,2.4)
  if(KF)r3b1Seg(L,sx*9.3,2.6,5.6,sx*9.6,-2.8,6.2,1.0,.12,C.bone,1,4)  // fangs hang outside the cheeks, clear of the eyes and nose
  else r3b1Seg(L,sx*4.6,.4,10.2,sx*5,-4.4,11.6,1.1,.12,C.bone,1,4)
  r3b1Put(L,new THREE.ConeGeometry(.9,3,4),C.iron,sx*8.5,3,7,1.1,0,0)
 }
 // aventail: three flared lames across the back of the neck
 for(let r=0;r<3;r++)r3b1Ring(L,{n:12,y:-3.4-r*3.6,rx:11+r*1.1,rz:10.6+r*1,h:4.2,fill:.94,tilt:-.18,c:'#34201e',c2:'#6a4640',a0:1.9,a1:4.38,salt:r})
 r3b1Horn(L,1,'#4a2a26','#c2402a');r3b1Horn(L,-1,'#4a2a26','#c2402a')
 const HH=[]
 r3b1Put(HH,new THREE.SphereGeometry(1,10,8),C.iron,0,.5,0,0,0,0,8.6,8.6,8.6)
 r3b1Put(HH,new THREE.SphereGeometry(1,10,6),C.iron,0,-4,4,0,0,0,6,5,6)
 r3b1Put(HH,new THREE.SphereGeometry(1,8,6),C.iron,0,-11,6.6,0,0,0,3.6,6,2.6)
 for(const sx of [1,-1])r3b1Put(L,new THREE.CylinderGeometry(3.6,4.2,2.4,8),C.brass,sx*9.2,3.2,-1.6,0,0,sx*1.35)
 // crest fin (red horsehair) over the skull
 const fs=new THREE.Shape()
 fs.moveTo(9,5);fs.quadraticCurveTo(10,17,0,21);fs.quadraticCurveTo(-8,23,-15,15);fs.quadraticCurveTo(-8,16,-7,12);fs.quadraticCurveTo(-2,11,-8,5);fs.lineTo(9,5)
 const fg=new THREE.ExtrudeGeometry(fs,{depth:2.2,bevelEnabled:false});fg.translate(0,0,-1.1)
 r3b1Put(L,fg,'#c2302a',0,0,0,0,-1.5708,0,1,1,1,C.deep)
 r3b1Put(L,r3b1Box,C.brass,0,5.4,0,0,0,0,3,1.4,17)
 // braided beard: iron-ringed braids, grey-black
 if(KF)r3b1Put(L,new THREE.SphereGeometry(1,10,7),'#2c2528',0,-10.9,6.2,0,0,0,4.8,3.6,3.4,'#1a1416')
 else r3b1Put(L,new THREE.SphereGeometry(1,10,7),'#2c2528',0,-9.4,6.6,0,0,0,6.2,5.8,4.6,'#1a1416')
 for(let b=-1;b<=1;b++){
  const bx=b*3.1,bz=8.2-Math.abs(b)*.7
  for(let i=0;i<4;i++)r3b1Put(L,new THREE.SphereGeometry(1.35-i*.12,6,5),i&1?'#3a3034':'#241c20',bx,-12-i*2.7,bz-i*.4,0,0,0,1,1.15,1)
  r3b1Put(L,new THREE.TorusGeometry(1.05,.28,4,8),C.brass,bx,-14.7,bz-1.1,1.5708,0,0)
  r3b1Put(L,new THREE.TorusGeometry(.9,.26,4,8),C.brass,bx,-20.6,bz-1.6,1.5708,0,0)
  r3b1Put(L,new THREE.ConeGeometry(.9,3,5),'#241c20',bx,-23,bz-1.9,3.14,0,0)
 }
 rig.headMesh=r3b1Mesh(rig,L,rig.head,HH)
 if(!KF)r3bEyes(rig,'#ffd9a0',-.5,10,3.7,1.25)
 r3bCape(rig,rig.head,{wTop:3.4,wBot:9,len:30,y:19,z:-9,top:'#c2302a',bottom:'#6a1810',hem:'#ff7a30',belly:2,cols:3,rows:6,sw:.7,amp:.7})
 // flame plume
 const fm=r3Glow('#ff8a3c',.9),fm2=r3Glow('#ffd08a',.8)
 const fl=[[0,22,.5,13,fm],[0,25,-2.5,9,fm2],[0,19.5,-5.4,11,fm],[0,27,-6,6,fm2]]
 for(const f of fl){const sp=new THREE.Sprite(f[4]);sp.position.set(f[0],f[1],f[2]);sp.scale.setScalar(f[3]);sp.renderOrder=3;sp.userData.s=f[3];rig.head.add(sp);rig.b1.flames.push(sp)}
 // ---------------- arms ----------------
 for(const [arm,sx] of [[rig.armR,1],[rig.armL,-1]]){
  arm.position.set(sx*23,22,0)
  L=[];G=[]
  r3b1Put(L,new THREE.CylinderGeometry(6.6,5.6,12,10),C.gamb,0,-7,0,0,0,0,1,1,1)
  r3b1Put(L,new THREE.CylinderGeometry(7.0,6.0,9,10,1,true),C.mail,0,-6.5,0,0,0,0,1,1,1)
  for(let i=0;i<5;i++)r3b1Put(L,new THREE.CylinderGeometry(6.9-i*.18,7.2-i*.18,2.3,10),i&1?'#3a2220':'#442724',0,-2.5-i*2.3,0,0,0,0,1,1,1)
  r3b1Put(L,new THREE.SphereGeometry(5.4,10,7),C.iron,0,-14,0,0,0,0,1,1,1,C.ironHi)              // elbow cop
  r3b1Seg(L,sx*2,-14,-3,sx*3.5,-12.5,-10,1.8,.15,C.ironLo,1,5)
  r3b1Put(L,new THREE.CylinderGeometry(6.3,5.2,14,10),C.iron,0,-21.5,0,0,0,0,1,1,1.02,C.ironLo)    // vambrace
  for(const yy of [-17,-26])r3b1Put(L,new THREE.CylinderGeometry(6.4,6.4,1.5,10),C.brass,0,yy,0,0,0,0,1.01,1,1.01)
  for(let i=0;i<3;i++)r3b1Seg(L,sx*5.4,-19-i*3.3,0,sx*8.6,-19.5-i*3.3,0,1.1,.12,C.ironHi,1,4)
  r3b1Put(L,new THREE.SphereGeometry(1,8,6),C.iron,0,-30.4,0,0,0,0,5.4,5.2,5.4,C.ironHi)           // fist
  r3b1Put(L,r3b1Box,C.brass,0,-30.4,4.2,0,0,0,7,2.3,1.6)
  for(let i=-1.5;i<=1.5;i++)r3b1Seg(L,i*1.7,-30.4,4.8,i*1.7,-30.4,7.6,.8,.1,C.ironHi,1,4)
  r3b1Put(L,new THREE.SphereGeometry(1.8,6,5),C.skinLo,sx*3.4,-27.8,3)
  {const H=[];r3b1Put(H,new THREE.CylinderGeometry(4.6,4,12,8),C.iron,0,-7,0);r3b1Put(H,new THREE.SphereGeometry(1,8,6),C.iron,0,-14,0,0,0,0,4,4,4);r3b1Put(H,new THREE.CylinderGeometry(4.4,3.6,13,8),C.iron,0,-21.5,0);r3b1Put(H,new THREE.SphereGeometry(1,8,6),C.iron,0,-30.4,0,0,0,0,3.6,3.6,3.6)
  r3b1Mesh(rig,L,arm,H)}
 }
 // ---------------- mace "Mountain-Breaker" ----------------
 rig.weapon.position.set(0,-30.4,0)
 L=[];G=[]
 r3b1Seg(L,0,0,-24,0,0,50,2.5,2.5,'#1a0f0e',1,8)
 r3b1Seg(L,0,0,-15,0,0,9,2.95,2.95,C.cord,1,8,'#6a1c16')
 r3b1Seg(L,0,0,22,0,0,38,2.95,2.95,C.cord,1,8,'#6a1c16')
 for(const z of [-24,-14,9,22,38,46]){r3b1Put(L,new THREE.CylinderGeometry(3.4,3.4,1.8,10),C.brass,0,0,z,1.5708,0,0)}
 r3b1Put(L,new THREE.CylinderGeometry(4.2,2.6,6,8),C.brass,0,0,-27,1.5708,0,0)
 r3b1Seg(L,0,0,-29,0,0,-40,2.2,.15,C.ironLo,1,6)
 for(let i=0;i<4;i++){const a=i*1.57+.4;r3b1Seg(L,Math.cos(a)*2.6,Math.sin(a)*2.6,-28.5,Math.cos(a)*5.4,Math.sin(a)*5.4,-35,.7,.1,C.brassHi,1,4)}
 for(let i=0;i<3;i++)r3b1Seg(L,Math.cos(i*2.1)*1.3,Math.sin(i*2.1)*1.3-.5,-30,Math.cos(i*2.1)*2.4,Math.sin(i*2.1)*2.4-6-i,-36-i*1.2,.8,.2,C.red,1,4)   // tassel
 // head: octagonal melon, 8 flanges, 3 pyramid spikes per flange
 const mp=[0,-11.2,5.2,-10.8,8.6,-7,10.2,-1,9.8,5,7.2,9.6,3.6,11.2,0,11.6]
 r3b1Put(L,r3bLathe(mp,8),C.iron,0,0,57,1.5708,0,0,1,1,1,C.ironHi)
 const fam=['#241412','#2c1a18']
 for(let i=0;i<8;i++){
  const a=i/8*6.2832+.3927,cx=Math.cos(a),cy=Math.sin(a)
  r3b1Put(L,r3b1Box,C.black,cx*9.6,cy*9.6,57,0,0,a,3.4,1.5,21,C.ironLo)
  for(const dz of [-6.5,0,6.5]){
   const rr=dz===0?10.5:9.6
   r3b1Seg(L,cx*(rr+.3),cy*(rr+.3),57+dz,cx*(rr+5.2),cy*(rr+5.2),57+dz,1.7,.1,C.ironHi,1,4,C.ironLo)
  }
  // crack lines across the faces between flanges
  const b=a+.3927,bx=Math.cos(b),by=Math.sin(b)
  let pz=-9,pr=7.6
  for(let j=1;j<=6;j++){
   const z=-9+j*3,rad=(j&1?10:9.5)-Math.abs(z)*.18,off=(j&1?.14:-.14)
   const px=Math.cos(b+off),py=Math.sin(b+off)
   r3b1Seg(G,bx*pr,by*pr,57+pz,px*rad,py*rad,57+z,.42,.36,C.seam,1,3,C.seamHi)
   pz=z;pr=rad
  }
 }
 r3b1Seg(L,0,0,66,0,0,76,3,.2,C.ironHi,1,6)
 r3b1Put(L,new THREE.CylinderGeometry(3.4,3.4,1.6,8),C.brass,0,0,66,1.5708,0,0)
 r3b1Put(G,new THREE.SphereGeometry(1.4,6,5),C.seamHi,0,0,57)
 {const H=[];r3b1Seg(H,0,0,-26,0,0,52,1.1,1.1,C.iron,1,6);r3b1Put(H,r3bLathe([0,-9.5,3.5,-9,7,-6,8.7,-1,8.3,4,5.8,8,2.4,9.4,0,9.6],8),C.iron,0,0,57,1.5708,0,0)
  r3b1Mesh(rig,L,rig.weapon,H)}
 r3b1GlowMesh(rig,G,rig.weapon,S[2])
 const sl=new THREE.Sprite(new THREE.SpriteMaterial({map:r3GlowTex,color:new THREE.Color('#ffb060'),transparent:true,opacity:.0,depthWrite:false,fog:false,toneMapped:false,blending:THREE.AdditiveBlending}))
 sl.position.set(0,0,58);sl.scale.setScalar(1);sl.visible=false;sl.renderOrder=4;rig.weapon.add(sl);rig.b1.slam=sl;rig.mats.push(sl.material)
 // ---------------- capes ----------------
 r3bCape(rig,rig.chest,{wTop:40,wBot:60,len:70,y:28,z:-13.5,top:'#6c231c',bottom:'#240806',hem:'#ff7a30',belly:7,jag:7,cols:8,rows:8})
 r3bCape(rig,rig.chest,{wTop:15,wBot:22,len:56,y:24,z:-14.6,top:'#1a0c0a',bottom:'#2a0c08',hem:'#ff6a2a',belly:5,jag:5,cols:4,rows:7,sw:.85,amp:1.1})
 r3bCape(rig,rig.chest,{wTop:9,wBot:13,len:40,y:24,z:-12.5,x:25,top:'#7a2620',bottom:'#2e0a08',hem:'#e0602a',belly:3,jag:4,cols:2,rows:5,sw:1.2,amp:1.3})
 r3bCape(rig,rig.chest,{wTop:9,wBot:13,len:40,y:24,z:-12.5,x:-25,top:'#7a2620',bottom:'#2e0a08',hem:'#e0602a',belly:3,jag:4,cols:2,rows:5,sw:1.2,amp:1.3})
 // embers
 rig.orbNode=new THREE.Group();rig.fx.add(rig.orbNode)
 const n=r3Gfx.quality==='low'?6:12,em=r3Glow('#ffb060',.9)
 for(let i=0;i<n;i++){const s=new THREE.Sprite(em);s.userData.i=i;rig.orbNode.add(s);rig.orb.push(s)}
 const sn=r3Gfx.quality==='low'?4:10,sm=r3Glow('#ff9a3c',1)
 for(let i=0;i<sn;i++){const s=new THREE.Sprite(sm);s.userData.i=i;s.renderOrder=3;rig.fx.add(s);rig.wisps.push(s)}
 rig.b1.Y=C
}
function r3b1Pose(rig,T,t){
 const mv=rig.speed,k=rig.k,s=Math.sin(t*1.5+rig.seed),ph=t*4.4,sp=Math.abs(Math.sin(ph))
 T[r3bBOB]=s*.9+mv*(-3.2*Math.pow(sp,7)+1.4*sp)
 T[r3bROLL]=Math.sin(ph)*.07*mv
 T[r3bLEAN]=.1*mv+.06
 T[r3bHX]=.12+.1*mv
 T[r3bTW]=Math.sin(ph)*.06*mv
 T[r3bARX]=-.38+.07*Math.sin(ph)*mv;T[r3bARZ]=.32;T[r3bALX]=.05-.25*Math.sin(ph)*mv;T[r3bALZ]=.3
 T[r3bWA]=r3bMix(-1.5,-1.25,mv)+s*.03;T[r3bGL]=0
 if(rig.mode===1){
  const q=r3bEase(k)
  T[r3bLEAN]=-.16*q;T[r3bBOB]=-7*q;T[r3bARX]=r3bMix(-.38,.55,q);T[r3bWA]=r3bMix(-1.5,.06,q);T[r3bTW]=.5*q;T[r3bALX]=-.9*q;T[r3bGL]=.5*q;T[r3bHX]=.28*q
 }else if(rig.mode===2){
  T[r3bLEAN]=.55;T[r3bARX]=-1.1;T[r3bWA]=1.35;T[r3bTW]=-.45;T[r3bALX]=-1;T[r3bALZ]=-.3;T[r3bBOB]=-4;T[r3bGL]=.6;T[r3bHX]=.4
 }else if(rig.mode===3){
  const q=r3bEase(k)
  T[r3bARX]=r3bMix(-.38,-2.75,q);T[r3bALX]=-2.55*q;T[r3bALZ]=-.35*q;T[r3bARZ]=.1
  T[r3bWA]=r3bMix(-1.5,-2.7,q);T[r3bLEAN]=-.28*q;T[r3bBOB]=k*k*24;T[r3bGL]=q;T[r3bHX]=-.2*q
 }else if(rig.mode===4){
  const q=k<.6?1:1-(k-.6)/.4
  T[r3bARX]=-.85;T[r3bALX]=-.95;T[r3bALZ]=-.3;T[r3bARZ]=.05;T[r3bWA]=r3bMix(-1.5,1.0,q)
  T[r3bLEAN]=.6*q;T[r3bBOB]=-10*q;T[r3bGL]=q;T[r3bHX]=.3*q
 }
}
const r3b1C=(x,a,b)=>x<a?a:x>b?b:x
function r3b1Fx(rig,flash,chill,glow){
 const b=rig.b1;if(!b)return
 const S=b.seam
 let heat=glow,boost=0
 if(rig.dying>=0){
  const k=Math.min(1,rig.dying/rig.dieLen)
  heat=0;boost=k<.3?1+k/.3*2:Math.max(0,3*(1-(k-.3)/.7))
 }
 if(b.S){if(flash>0)b.S.flash(flash*.4,'#ffe2c0');else if(chill>0)b.S.flash(.16,'#9fd8ff');else b.S.flash(0)}
 for(let i=0;i<3;i++){
  const a=r3b1C(heat*3.2-i*.9,0,1)
  const v=(.5+.12*Math.sin(b.t*3.1+i*1.7))+a*1.25+boost+flash*1.1
  S[i].color.setScalar(v)
 }
}
function r3b1Update(rig,dt,t){
 const b=rig.b1;if(!b)return
 b.t=t
 const g=Math.max(0,rig.pose[r3bGL]),f=b.flames
 for(let i=0;i<f.length;i++){
  const sp=f[i],w=1+.22*Math.sin(t*9+i*2.3)+.12*Math.sin(t*15.7+i)
  sp.scale.setScalar(sp.userData.s*w*(1+g*.9)*b.fa)
  sp.position.y+=((i===0?22:i===1?25:i===2?19.5:27)+g*3*(i&1?1:.6)-sp.position.y)*Math.min(1,dt*8)
 }
 const sl=b.slam
 if(sl){
  const on=rig.mode===4&&rig.k<.55&&rig.dying<0
  sl.visible=on
  if(on){const q=1-rig.k/.55;sl.scale.setScalar(22+30*(1-q));sl.material.opacity=.85*q}
 }
}
function r3b1Fade(rig,a){
 // flame-plume sprites use shared materials: scale them with a so they fade instead of the model shrinking
 if(rig.b1){rig.b1.fa=a;if(rig.b1.S)rig.b1.S.fade(a)}
}
function r3b1Dispose(rig){const b=rig.b1;if(b&&b.S){b.S.dispose();b.S=null}}
if(r3b1Enabled&&typeof r3Art!=='undefined'&&r3Art&&r3Art.bosses)r3Art.bosses.chiyan={build:r3b1Build,pose:r3b1Pose,update:r3b1Update,fx:r3b1Fx,fade:r3b1Fade,dispose:r3b1Dispose}
