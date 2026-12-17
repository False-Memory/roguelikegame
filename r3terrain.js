// r3terrain.js - wave 8 (owner terrain3d, prefix r3ter): native 3D models for terrain.js solids and breakables.
// One InstancedMesh per type (5 solids + 3 breakables of the current trial), the r3world prop shader (toon, sway,
// dithered fade near the hero), matrices rewritten only when ter.rev changes or the camera moved. Breaks: pooled
// debris, dust puffs and a flash; hits: a squash-wobble and a white flash on the instance. Fire pools are native too.
// Lanterns feed r3world's real lights and glow halos. Old scenery: r3world's r3wFill asks r3terKeep (below).

// ---------- what r3world may still place while terrain is on (walk-through dressing only) ----------
const r3terKeepSet=new Set(['grass','pool','s3reeds','s3lotus','s3walk','fbmound','s5bones','s5tamarisk','s5dune'])
function r3terKeep(n,s){return r3terKeepSet.has(n)||(n==='rocks'&&s<=.5)}

const r3ter={group:null,trial:-1,types:{},list:[],built:false,rev:-1,camX:1e9,camY:1e9,anim:false,
 debris:null,dust:null,flash:[],fire:null,disc:null,wq:'',lcBase:0,glBase:0,lcN:0,glN:0,feedDirty:true,
 lc:new Float32Array(4*40),gl:new Float32Array(8*60),pAlive:0,dAlive:0,poolsOn:false,err:0}
const r3terM=new THREE.Matrix4(),r3terQ=new THREE.Quaternion(),r3terE=new THREE.Euler(),r3terS=new THREE.Vector3()
const r3terP=new THREE.Vector3(),r3terC=new THREE.Color(),r3terPt=[0,0,0],r3terWhite=new THREE.Color(1,1,1)

// ---------- geometry helpers ----------
function r3terLathe(pts,seg){const v=[];for(let i=0;i<pts.length;i+=2)v.push(new THREE.Vector2(pts[i],pts[i+1]));return new THREE.LatheGeometry(v,seg||12)}
function r3terBox(b,w,h,d,col,x,y,z,ry,o){r3wAdd(b,new THREE.BoxGeometry(w,h,d),col,r3wTRS(x,y,z,0,ry||0,0),o)}
// Crate: plank body and a darker frame on all twelve edges.
function r3terCrate(b,w,h,d,body,frame,t){
 r3terBox(b,w-2,h-2,d-2,body,0,h/2,0)
 for(const sx of [-1,1])for(const sz of [-1,1])r3terBox(b,t,h,t,frame,sx*(w/2-t/2),h/2,sz*(d/2-t/2))
 for(const sy of [t/2,h-t/2])for(const s of [-1,1]){r3terBox(b,w,t,t,frame,0,sy,s*(d/2-t/2));r3terBox(b,t,t,d,frame,s*(w/2-t/2),sy,0)}
}
// Jar of radius r and height h (profile of a wide-bellied storage jar).
function r3terJar(b,r,h,col,o){
 const q=r/16,k=h/34
 r3wAdd(b,r3terLathe([0,0,9*q,0,13*q,5*k,15.5*q,14*k,14.2*q,23*k,9.5*q,29*k,7*q,31*k,8.6*q,33*k,7.6*q,34*k,0,34*k],14),col,r3wTRS(0,0,0),o)
}
// Collar under a trunk or pole: makes the whole collision circle visible (roots and earth, or a stone block).
function r3terCollar(b,P,r,kind,snow){
 const sn=snow?{snow:P.snow,snowY:.5}:undefined
 if(kind==='stone'){r3terBox(b,r*1.7,10,r*1.7,P.stoneD,0,5,0,0,sn);r3terBox(b,r*1.2,8,r*1.2,P.stone,0,14,0,0,sn);return}
 r3wAdd(b,new THREE.CylinderGeometry(r*.6,r,10,10),P.rock,r3wTRS(0,5,0),sn)
 const rnd=r3wRng(r*31+7)
 for(let i=0;i<4;i++){const a=i*1.57+rnd()*.6;r3wAdd(b,r3wBlob(rnd,.4,0),P.rock,r3wTRS(Math.cos(a)*r*.82,3,Math.sin(a)*r*.82,0,a,0,[r*.28,r*.22,r*.24]),sn)}
}

// ---------- custom models (where r3world / r3stage have none that fits the collision shape) ----------
const r3terCustom={
 // Long walls built at their collision length (150) so the box fit no longer squashes a 230-380 long model.
 courtwall(P,L,rnd,b){
  r3terBox(b,150,12,36,P.stoneD,0,6,0,0,{snow:P.snow,snowY:.8})
  r3wAdd(b,new THREE.BoxGeometry(142,46,18),P.wall,r3wTRS(0,35,0),{jit:rnd})
  if(P.snow){r3wAdd(b,new THREE.CylinderGeometry(22,22,19,14),'#0e1226',r3wTRS(0,32,0,Math.PI/2,0,0))
   r3wAdd(b,new THREE.TorusGeometry(22,2.6,4,14),P.stone,r3wTRS(0,32,0))}
  else for(const x of [-40,40]){r3terBox(b,28,22,19,P.roof,x,36,0);r3terBox(b,2,22,19.4,P.wood,x,36,0);r3terBox(b,28,2,19.4,P.wood,x,36,0)}
  r3wAdd(b,r3wRoof(4,22,13,3,132),P.roof,r3wTRS(0,58,0))
  r3terBox(b,140,3.4,3.4,P.ridge||P.roof,0,70.5,0)
  return b
 },
 cloisterwall(P,L,rnd,b){
  const sn={snow:P.snow,snowY:.5}
  r3terBox(b,150,14,36,P.stoneD,0,7,0,0,sn)
  r3terBox(b,144,8,25,'#4e1a16',0,18,0)
  r3wAdd(b,new THREE.BoxGeometry(142,74,22),P.wall,r3wTRS(0,59,0),{jit:rnd})
  for(const x of [-46,46]){
   r3terBox(b,40,34,23,P.stoneD,x,62,0);r3terBox(b,32,26,23.6,'#1a1e28',x,62,0)
   for(const q of [-8,0,8])r3terBox(b,2,26,24.2,P.stoneD,x+q,62,0)
  }
  r3terBox(b,36,26,23.4,'#e2d6b8',0,64,0);r3terBox(b,30,20,23.8,'#2a1c18',0,64,0)
  r3terBox(b,148,6,28,P.roof,0,98,0)
  r3wAdd(b,r3wRoof(4,24,13,3,136),P.roof,r3wTRS(0,100,0),sn)
  r3terBox(b,138,3.6,3.6,P.stoneD,0,112.5,0,0,sn)
  return b
 },
 // Rammed-earth rampart with a beacon basket on top (the frontier's lamp: it feeds r3world's lights).
 rampartwall(P,L,rnd,b){
  r3s5Courses(b,rnd,-75,75,0,40,6,25,0,k=>[k>3?(k-3)*9+rnd()*5:rnd()*3,k>2?(k-2)*7+rnd()*5:rnd()*3])
  for(let i=0;i<4;i++){const x=-60+i*30+rnd()*10;r3wAdd(b,r3wBlob(rnd,.5,0),r3s5Earth[i%4],r3wTRS(x,146+rnd()*4,(rnd()-.5)*12,0,rnd()*3,0,[9+rnd()*6,5+rnd()*4,8+rnd()*5]),{jit:rnd})}
  for(const y of [38,88])for(let x=-60;x<=60;x+=40)for(const s of [-1,1])r3terBox(b,5,5,4,'#3a2616',x,y,s*20.5)
  r3terBox(b,146,2,41,'#6e5a34',0,62.5,0)
  r3wAdd(b,new THREE.CylinderGeometry(10,6,12,8),'#2a2420',r3wTRS(-30,156,0))
  r3wAdd(b,new THREE.SphereGeometry(8,8,5),'#ff9a40',r3wTRS(-30,163,0,0,0,0,[1,.7,1]),{glow:1})
  return b
 },
 palisade(P,L,rnd,b){
  r3terBox(b,150,8,36,P.rock,0,4,0)
  for(let i=0;i<11;i++){
   const x=-67+i*13.4,h=74+rnd()*16,r=6.2,col=i%3?P.bark||L.wood:L.woodD
   r3wAdd(b,new THREE.CylinderGeometry(r*.92,r,h,6),col,r3wTRS(x,4+h/2,0,0,rnd(),(rnd()-.5)*.05))
   r3wAdd(b,new THREE.ConeGeometry(r*.92,12,6),i%4?'#2a1c14':'#7a2a14',r3wTRS(x,4+h+6,0),{glow:i%4?0:.5})
  }
  for(const y of [30,62])r3terBox(b,148,5,5,L.woodD,0,y,8)
  for(const x of [-52,0,52])r3wSeg(b,x,8,-17,x,56,-5,5,L.wood)
  return b
 },
 bellframe(P,L,rnd,b){
  const sn={snow:P.snow,snowY:.6}
  for(const s of [-1,1]){
   r3terBox(b,22,12,60,P.stoneD,s*44,6,0,0,sn)
   r3terBox(b,10,200,10,P.lac,s*44,112,0)
   for(const z of [-1,1])r3wSeg(b,s*44,12,z*26,s*44,92,z*4,5,P.wood)
  }
  r3terBox(b,112,10,12,P.lac,0,207,0,0,sn);r3terBox(b,98,6,8,P.wood,0,182,0)
  r3wAdd(b,r3wRoof(4,30,30,8,62),P.roof,r3wTRS(0,212,0),sn)
  r3wRidges(b,4,30,30,8,212,P.ridge,1.6,62)
  r3terBox(b,4,10,4,'#3a2a1a',0,174,0)
  r3wAdd(b,r3terLathe([20,100,19,104,16,116,14.5,150,12,166,6,172,0,173],16),'#8a6a32',r3wTRS(0,0,0))
  r3wAdd(b,new THREE.TorusGeometry(19.5,1.6,4,16),'#6a4e22',r3wTRS(0,104,0,Math.PI/2,0,0))
  r3wAdd(b,new THREE.CylinderGeometry(3.6,3.6,56,7),P.wood,r3wTRS(0,138,-24,0,0,Math.PI/2))
  for(const x of [-22,22])r3wSeg(b,x,180,-24,x,140,-24,1.4,'#c8b080')
  return b
 },
 perch(P,L,rnd,b){
  r3wAdd(b,new THREE.CylinderGeometry(12,14,8,8),P.stoneD,r3wTRS(0,4,0))
  r3wAdd(b,new THREE.CylinderGeometry(5.6,7.4,98,7),L.wood,r3wTRS(0,56,0,(rnd()-.5)*.06,0,0))
  for(const y of [28,72])r3wAdd(b,new THREE.TorusGeometry(6.8,1.3,4,10),'#a08a60',r3wTRS(0,y,0,Math.PI/2,0,0))
  r3wAdd(b,new THREE.CylinderGeometry(7.5,7.5,3,7),L.woodD,r3wTRS(0,106,0))
  r3wAdd(b,r3wBlob(rnd,.2,1),'#1c1e22',r3wTRS(0,113,0,-.3,0,0,[7,6.5,12]))
  r3wSeg(b,0,114,7,0,124,11,3.2,'#1c1e22')
  r3wAdd(b,r3wBlob(rnd,.1,1),'#1c1e22',r3wTRS(0,125,12,0,0,0,[3.4,3.4,4.6]))
  r3wAdd(b,new THREE.ConeGeometry(1.3,7,4),'#c8a040',r3wTRS(0,125,18,Math.PI/2,0,0))
  for(const s of [-1,1])r3wAdd(b,new THREE.BoxGeometry(1.2,9,13),'#22252a',r3wTRS(s*7,113,-1,0,0,s*.4))
  return b
 },
 stele(P,L,rnd,b){
  const sn={snow:P.snow,snowY:.7}
  r3terBox(b,64,12,30,P.stoneD,0,6,0,0,sn)
  r3terBox(b,56,8,25,P.stone,0,16,0,0,sn)
  r3terBox(b,46,100,14,P.stone,0,70,0)
  r3terBox(b,52,9,18,P.stoneD,0,124.5,0,0,sn)
  r3wAdd(b,r3wRoof(4,26,12,4,28),P.roof,r3wTRS(0,129,0),sn)
  r3wAdd(b,new THREE.CylinderGeometry(10,10,1.6,18),'#dfe8ff',r3wTRS(0,98,7.4,Math.PI/2,0,0),{glow:.7})
  for(const x of [-10,0,10])r3terBox(b,2.6,44,1,P.ink||'#1a1a28',x,58,7.2)
  return b
 },
 // ---- breakables (size r16 h34 small, r20 h40 medium, r20 h74 special) ----
 clayjar(P,L,rnd,b){
  r3terJar(b,16,32,'#9a5838')
  r3wAdd(b,new THREE.SphereGeometry(9.5,10,5,0,6.29,0,1.6),L.accent,r3wTRS(0,31,0,0,0,0,[1,.55,1]))
  r3wAdd(b,new THREE.TorusGeometry(8,1,4,12),'#d8c090',r3wTRS(0,31.5,0,Math.PI/2,0,0))
  r3wAdd(b,new THREE.TorusGeometry(15.4,.9,4,16),'#6a3a22',r3wTRS(0,15,0,Math.PI/2,0,0))
  return b
 },
 teacrate(P,L,rnd,b){
  r3terCrate(b,34,30,30,L.wood,L.woodD,3)
  r3terBox(b,14,12,.8,'#e8dcc0',0,16,15.2);r3terBox(b,8,8,.6,L.accent,0,16,15.7)
  r3terBox(b,35,1.6,31,'#c8b080',0,22,0)
  return b
 },
 lanternstand(P,L,rnd,b){
  for(const r of [0,Math.PI/2])r3terBox(b,36,4,6,L.woodD,-6,2,0,r)
  r3wAdd(b,new THREE.CylinderGeometry(2,2.8,70,6),L.wood,r3wTRS(-6,36,0))
  r3terBox(b,22,3,3,L.wood,2,68,0)
  r3wSeg(b,-6,52,0,4,67,0,2,L.wood)
  r3wAdd(b,new THREE.CylinderGeometry(.6,.6,8,4),'#1a1414',r3wTRS(8,63,0))
  r3wAdd(b,new THREE.CylinderGeometry(5,5,3,8),'#1e1a18',r3wTRS(8,58,0))
  r3wAdd(b,new THREE.SphereGeometry(9.5,10,7),P.paper||'#f0e0c0',r3wTRS(8,45,0,0,0,0,[1,1.3,1]),{glow:.85})
  r3wAdd(b,new THREE.CylinderGeometry(4.5,4.5,2.5,8),'#1e1a18',r3wTRS(8,32,0))
  return b
 },
 ashurn(P,L,rnd,b){
  r3wAdd(b,r3terLathe([0,0,10,0,12,4,15.5,13,15,22,12,29,13.5,33,0,33],14),'#3e3634',r3wTRS(0,0,0))
  r3wAdd(b,new THREE.CylinderGeometry(11.5,11.5,1,12),'#ff7a30',r3wTRS(0,31.5,0),{glow:.9})
  for(const s of [-1,1])r3wAdd(b,new THREE.TorusGeometry(4,1.3,4,8),'#5a504a',r3wTRS(s*15,24,0,0,Math.PI/2,0))
  r3wAdd(b,new THREE.TorusGeometry(15.4,1,4,16),'#2a2220',r3wTRS(0,13,0,Math.PI/2,0,0))
  return b
 },
 supplycrate(P,L,rnd,b){
  r3terCrate(b,36,32,30,'#5e4028','#2a2624',3.2)
  r3wSeg(b,-15,3,15.6,15,29,15.6,3,'#3e2a1a')
  r3terBox(b,10,10,.8,'#c8a878',-8,20,15.4)
  return b
 },
 offerjar(P,L,rnd,b){
  r3terJar(b,15,32,'#dfe2ea')
  r3wAdd(b,new THREE.TorusGeometry(14.8,1.4,4,16),'#3a4a8a',r3wTRS(0,15,0,Math.PI/2,0,0))
  r3wAdd(b,new THREE.TorusGeometry(11.5,.9,4,16),'#3a4a8a',r3wTRS(0,25,0,Math.PI/2,0,0))
  r3wAdd(b,new THREE.SphereGeometry(8.6,10,5,0,6.29,0,1.6),'#c8a050',r3wTRS(0,32,0,0,0,0,[1,.5,1]))
  r3wAdd(b,new THREE.SphereGeometry(2.4,6,4),'#c8a050',r3wTRS(0,36.5,0))
  return b
 },
 offertable(P,L,rnd,b){
  r3terBox(b,38,4,26,P.lac||L.wood,0,22,0)
  for(const x of [-16,16])for(const z of [-10,10])r3terBox(b,3.4,20,3.4,L.woodD,x,10,z)
  r3terBox(b,34,3,22,L.woodD,0,16,0)
  r3terBox(b,20,.8,27,L.accent,0,24.4,0)
  for(const x of [-10,10]){
   r3wAdd(b,new THREE.CylinderGeometry(6.5,5,1.4,12),'#e8e4dc',r3wTRS(x,25.2,0))
   for(const [dx,dz,dy] of [[-2.4,-1.6,0],[2.4,-1.6,0],[0,2.2,0],[0,0,3.6]])r3wAdd(b,new THREE.SphereGeometry(3,8,6),'#f0a080',r3wTRS(x+dx,29+dy,dz))
  }
  for(const x of [-15,15]){r3wAdd(b,new THREE.CylinderGeometry(1.4,1.4,10,6),'#c83a2a',r3wTRS(x,29,-9));r3wAdd(b,new THREE.ConeGeometry(1.4,4,5),'#ffd27a',r3wTRS(x,36,-9),{glow:1})}
  return b
 },
 fishbasket(P,L,rnd,b){
  r3wAdd(b,r3terLathe([0,0,12,0,15,6,15.5,16,12,26,7,31,7.5,34,0,34],12),'#9a7a48',r3wTRS(0,0,0))
  for(const y of [5,13,21,28])r3wAdd(b,new THREE.TorusGeometry(y<20?15.2:y<25?12.6:8,1,3,14),'#6a5230',r3wTRS(0,y,0,Math.PI/2,0,0))
  for(let i=0;i<3;i++){const a=i*2.1;r3wAdd(b,new THREE.ConeGeometry(3.2,9,4),'#b8c4c4',r3wTRS(Math.cos(a)*3,37,Math.sin(a)*3,(i-1)*.4,a,.3,[1,1,.35]))}
  return b
 },
 winecask(P,L,rnd,b){
  r3wAdd(b,r3terLathe([0,0,15,0,17.5,8,18.4,20,17.5,32,15,39,0,39],14),'#7a5a3a',r3wTRS(0,0,0))
  for(const [y,r] of [[3,15.8],[20,18.6],[36,15.8]])r3wAdd(b,new THREE.TorusGeometry(r,1.3,4,16),'#2a2420',r3wTRS(0,y,0,Math.PI/2,0,0))
  r3terBox(b,15,.8,15,L.accent,0,39.2,0,.785)
  r3terBox(b,7,.6,7,'#f0e0c0',0,39.8,0,.785)
  return b
 },
 reedlantern(P,L,rnd,b){
  for(let i=0;i<3;i++){const a=i*2.094+.3;r3wSeg(b,Math.cos(a)*18,0,Math.sin(a)*18,0,74,0,2.6,i?'#a89060':'#8a7448')}
  r3wAdd(b,new THREE.TorusGeometry(3.4,1.2,4,8),'#6a5230',r3wTRS(0,70,0,Math.PI/2,0,0))
  r3wAdd(b,new THREE.CylinderGeometry(.6,.6,12,4),'#1a1414',r3wTRS(0,62,0))
  r3wAdd(b,new THREE.CylinderGeometry(7.5,7.5,15,8),P.paper||'#f0e0c0',r3wTRS(0,48,0),{glow:.85})
  for(const y of [40,56])r3wAdd(b,new THREE.CylinderGeometry(8.2,8.2,2,8),'#2a2018',r3wTRS(0,y,0))
  return b
 },
 frostjar(P,L,rnd,b){
  r3terJar(b,16,31,'#6a7a8c')
  r3wAdd(b,new THREE.TorusGeometry(15.2,1.1,4,16),'#c8d4e4',r3wTRS(0,14,0,Math.PI/2,0,0))
  r3wAdd(b,r3wBlob(rnd,.3,1),'#eef3f8',r3wTRS(0,32,0,0,0,0,[10,4,10]))
  for(let i=0;i<5;i++){const a=i*1.26;r3wAdd(b,new THREE.ConeGeometry(1.4,5,4),'#dfe8f4',r3wTRS(Math.cos(a)*14.5,20,Math.sin(a)*14.5,Math.PI,0,0))}
  return b
 },
 sutrabox(P,L,rnd,b){
  r3terBox(b,32,24,24,'#5a1a16',0,12,0)
  r3terBox(b,34.5,4,26.5,'#2a0e0c',0,25,0)
  for(const sx of [-1,1])for(const sz of [-1,1])for(const y of [2,25])r3terBox(b,4.2,4.2,4.2,'#c8a050',sx*15.5,y,sz*11.5)
  r3wAdd(b,new THREE.CylinderGeometry(4.2,4.2,24,10),'#e8dcc0',r3wTRS(0,31.2,0,0,0,Math.PI/2))
  for(const s of [-1,1])r3wAdd(b,new THREE.CylinderGeometry(1.6,1.6,4,6),'#3a2418',r3wTRS(s*14,31.2,0,0,0,Math.PI/2))
  r3terBox(b,1.5,14,24.4,'#c8a050',0,13,0)
  return b
 },
 handbell(P,L,rnd,b){
  r3terBox(b,36,5,22,L.woodD,0,2.5,0)
  for(const s of [-1,1])r3terBox(b,4,60,4,L.wood,s*15,34,0)
  r3terBox(b,38,5,7,L.woodD,0,66,0)
  r3wAdd(b,r3terLathe([12.5,24,12,27,10,34,9.5,48,7,57,0,58],14),'#b08a3a',r3wTRS(0,0,0))
  r3wAdd(b,new THREE.TorusGeometry(12.4,1.2,4,14),'#806024',r3wTRS(0,26,0,Math.PI/2,0,0))
  r3wAdd(b,new THREE.CylinderGeometry(1.2,1.2,6,5),'#3a2a1a',r3wTRS(0,61,0))
  r3wAdd(b,new THREE.SphereGeometry(3,6,4),'#6a4e22',r3wTRS(0,22,0))
  return b
 },
 waterjar(P,L,rnd,b){
  r3terJar(b,16,30,'#5e5c42')
  r3wAdd(b,new THREE.CylinderGeometry(9.6,9.6,2,14),'#7a5a38',r3wTRS(0,31,0))
  r3wSeg(b,-2,32,0,10,40,6,1.6,'#4a3420')
  r3wAdd(b,new THREE.SphereGeometry(3,8,4,0,6.29,1.57,1.57),'#4a3420',r3wTRS(-2,33,0))
  r3wAdd(b,new THREE.TorusGeometry(15.4,1,4,16),'#3a3a28',r3wTRS(0,13,0,Math.PI/2,0,0))
  return b
 },
 rationcrate(P,L,rnd,b){
  r3terCrate(b,32,24,28,'#7a5a38','#4a3420',2.6)
  r3wAdd(b,r3wBlob(rnd,.25,1),'#c8b080',r3wTRS(-2,30,0,0,.4,.2,[13,7,10]))
  r3wAdd(b,new THREE.TorusGeometry(3,1,4,8),'#8a6a40',r3wTRS(9,32,0,0,Math.PI/2,0))
  return b
 }
}

// ---------- the model table: trial -> type -> [source, fit, options] ----------
// source: an r3world / stage def name, or a r3terCustom builder. fit: 'r' (circle: scale the base to the radius),
// 'box' (scale the base to w x d; long side along x), 'trunk' (keep the size; a collar of the collision radius).
// cols: debris colours [main, second] (null = the palette's stone/rock).
const r3terTable=[
 {lantern:['slantern','r',{noY:1}],bamboo:['bamboo','r',{collar:'roots'}],boulder:['boulder','r'],wall:['courtwall','box'],pavilion:['pavilion','r'],
  clayjar:['clayjar','r',{cols:['#9a5838','#c8402c']}],teacrate:['teacrate','r',{cols:['#6a4630','#3e2a1e']}],lanternstand:['lanternstand','r',{cols:['#6a4630','#f0d8a0'],glows:[[8,45,0,140,.75]]}]},
 {brazier:['brazier','r',{noY:1}],basalt:['boulder','r'],cpine:['pine','trunk',{collar:'roots'}],palisade:['palisade','box',{cols:['#4a3a2a','#2a1c14']}],banner:['banner','trunk',{collar:'stone'}],
  ashurn:['ashurn','r',{cols:['#3e3634','#ff7a30']}],supplycrate:['supplycrate','r',{cols:['#5e4028','#2a2624']}],weaponrack:['rack','r',{cols:['#6a4a2c','#8a8a90']}]},
 {stele:['stele','box'],lantern:['slantern','r',{noY:1}],spine:['pine','trunk',{collar:'roots'}],swall:['courtwall','box'],mpav:['pavilion','r'],
  offerjar:['offerjar','r',{cols:['#dfe2ea','#3a4a8a']}],offertable:['offertable','r',{cols:['#4a3a48','#f0a080']}],incense:['incense','r',{cols:['#8a7a50','#c8a050']}]},
 {perch:['perch','r'],sampan:['s3sampan','box'],willow:['s3willow','trunk',{collar:'roots'}],flamp:['s3lamp','r',{noY:1}],hut:['s3hut','box'],
  fishbasket:['fishbasket','r',{cols:['#9a7a48','#b8c4c4']}],winecask:['winecask','r',{cols:['#7a5a3a','#2a2420']}],reedlantern:['reedlantern','r',{cols:['#a89060','#f0d8a0'],glows:[[0,48,0,130,.75]]}]},
 {fpine:['fbpine','trunk',{collar:'roots'}],stupa:['fbstupa','r',{light:[0,58,0,1]}],flagpole:['fbprayer','r'],fwall:['cloisterwall','box'],bellframe:['bellframe','box'],
  frostjar:['frostjar','r',{cols:['#6a7a8c','#eef3f8']}],sutrabox:['sutrabox','r',{cols:['#5a1a16','#c8a050']}],handbell:['handbell','r',{cols:['#b08a3a','#4a2c24']}]},
 {rampart:['rampartwall','box',{light:[-30,190,0,.55],glows:[[-30,166,0,150,.6]]}],cheval:['s5cheval','box'],cart:['s5cart','box'],cairn:['s5cairn','r'],poplar:['s5poplar','trunk',{collar:'roots'}],
  waterjar:['waterjar','r',{cols:['#5e5c42','#7a5a38']}],rationcrate:['rationcrate','r',{cols:['#7a5a38','#c8b080']}],spearrack:['rack','r',{cols:['#7a5a38','#9a9aa0']}]}
]

// Fits a built model (r3wB arrays) to the collision footprint; returns the transform so lights/glows follow it.
function r3terFit(b,mode,tw,td,th,o){
 const pos=b.pos,nor=b.nor,ink=b.ink,n=pos.length
 let maxY=1;for(let i=1;i<n;i+=3)if(pos[i]>maxY)maxY=pos[i]
 const lowH=Math.max(8,Math.min(30,maxY*.3))
 let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9
 for(let i=0;i<n;i+=3)if(pos[i+1]<lowH){x0=Math.min(x0,pos[i]);x1=Math.max(x1,pos[i]);z0=Math.min(z0,pos[i+2]);z1=Math.max(z1,pos[i+2])}
 if(x0>x1){x0=z0=-1;x1=z1=1}
 const swap=mode==='box'&&(z1-z0)>(x1-x0)*1.05
 if(swap){const a=x0,c=x1;x0=z0;x1=z1;z0=-c;z1=-a}
 const f={cx:(x0+x1)/2,cz:(z0+z1)/2,kx:1,ky:1,kz:1,swap}
 if(mode==='box'){
  f.kx=tw/Math.max(1,x1-x0);f.kz=td/Math.max(1,z1-z0)
  f.ky=Math.max(.6*Math.min(f.kx,f.kz),Math.min(1.6*Math.max(f.kx,f.kz),th/maxY))
 }else if(mode==='r'){
  f.kx=f.kz=tw/Math.max(1,x1-x0,z1-z0)
  f.ky=o&&o.noY?Math.max(.85,Math.min(1.15,th/maxY)):th/maxY
 }
 for(let i=0;i<n;i+=3){
  let x=pos[i],z=pos[i+2];if(swap){const t=x;x=z;z=-t}
  pos[i]=(x-f.cx)*f.kx;pos[i+1]*=f.ky;pos[i+2]=(z-f.cz)*f.kz
  for(const A of [nor,ink]){
   let nx=A[i],nz=A[i+2];if(swap){const t=nx;nx=nz;nz=-t}
   nx/=f.kx;const ny=A[i+1]/f.ky;nz/=f.kz
   const l=Math.hypot(nx,ny,nz)||1;A[i]=nx/l;A[i+1]=ny/l;A[i+2]=nz/l
  }
 }
 return f
}
function r3terMapPt(f,x,y,z,out){if(f.swap){const t=x;x=z;z=-t}out[0]=(x-f.cx)*f.kx;out[1]=y*f.ky;out[2]=(z-f.cz)*f.kz;return out}

function r3terMat(def){
 const m=new THREE.MeshToonMaterial({vertexColors:true,gradientMap:r3Ramp()})
 m.onBeforeCompile=sh=>{r3wVertPatch(sh,def,false);r3wFragPatch(sh,true)}
 m.customProgramCacheKey=()=>'r3terp'
 return m
}

// ---------- build the eight meshes of a trial ----------
function r3terFree(){
 for(const t of r3ter.list){r3ter.group.remove(t.mesh);t.mesh.geometry.dispose();t.mesh.material.dispose();if(t.mesh.dispose)t.mesh.dispose()}
 r3ter.list=[];r3ter.types={};r3ter.trial=-1;r3ter.built=false
}
function r3terBuild(trial){
 r3terFree()
 const T=terTypes[trial]||terTypes[0],L=terLooks[trial]||terLooks[0],tab=r3terTable[trial]||r3terTable[0]
 const W=r3wStageWorld(trial),P=Object.assign({},W.pal,{lantern:W.lantern,core:W.core})
 const q=r3Gfx.quality||'high',shadows=!!r3Gfx.shadows&&q!=='low'
 const defs=[]
 // shadow pass budget is 4 calls: the solid type with the smallest volume does not cast (5 types per trial)
 let noCast=null,vMin=1e18
 for(const d of T.solids){const v=(d.shape?d.w*d.d:4*d.r*d.r)*d.h;if(v<vMin){vMin=v;noCast=d.type}}
 for(const d of T.solids)defs.push([d,1])
 for(const d of T.breaks)defs.push([d,0])
 for(const [d,solid] of defs){
  const e=tab[d.type];if(!e)continue
  const [src,fit,o0]=e,o=o0||{}
  const cust=r3terCustom[src],wdef=cust?null:((W.defs&&W.defs[src])||r3wDefs[src])
  if(!cust&&!wdef){console.error('r3terrain: no model for '+d.type);continue}
  const rnd=r3wRng(r3wHash(trial,d.type.length,d.type.charCodeAt(0)))
  const b=cust?cust(P,L,rnd,r3wB(false)):wdef.build(P,rnd,r3wB(wdef.flat))
  const tw=d.shape?d.w:d.r*2,td=d.shape?d.d:d.r*2
  const f=r3terFit(b,fit,tw,td,d.h,o)
  if(o.collar)r3terCollar(b,P,d.r,o.collar,L.snow)
  const geo=r3wGeo(b)
  const pdef={sway:wdef?Math.min(wdef.sway||0,6):0,h:wdef?wdef.h:d.h,fade:solid?(wdef&&wdef.fade?wdef.fade:[Math.min(90,d.h*.5),Math.min(220,d.h+60)]):[0,1],ink:0}
  const cap=solid?36:26
  const mesh=new THREE.InstancedMesh(geo,r3terMat(pdef),cap)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  for(let i=0;i<cap;i++)mesh.setColorAt(i,r3terC.setRGB(1,1,1))
  mesh.count=0;mesh.visible=false;mesh.frustumCulled=false
  mesh.castShadow=shadows&&solid&&d.type!==noCast;mesh.receiveShadow=shadows&&solid // PERF-RULES: terrain shadow pass <= 4 calls
  mesh.name='r3ter-'+d.type
  r3ter.group.add(mesh)
  // lantern light and glow halos (local, after the fit)
  let light=null
  if(wdef&&wdef.light)light=r3terMapPt(f,wdef.light[0],wdef.light[1],wdef.light[2],[0,0,0]).concat(wdef.lightK||1)
  else if(o.light)light=r3terMapPt(f,o.light[0],o.light[1],o.light[2],[0,0,0]).concat(o.light[3]||1) // table lamp (trials 4-5)
  const glows=[],gsrc=o.glows||(wdef&&wdef.glows)||[]
  for(const g of gsrc){const pt=r3terMapPt(f,g[0],g[1],g[2],[0,0,0]);glows.push([pt[0],pt[1],pt[2],g[3]*Math.min(1,Math.max(f.kx,f.kz))*(solid?1:.6),g[4]])}
  const cols=(o.cols||[P.stone||L.stone,P.rock||L.stoneD]).map(c=>new THREE.Color(c))
  const t={type:d.type,solid,mesh,cap,n:0,light,glows,cols,r:d.r,h:d.h}
  r3ter.types[d.type]=t;r3ter.list.push(t)
 }
 r3ter.trial=trial;r3ter.built=true;r3ter.rev=-1;r3ter.feedDirty=true
}

// ---------- pools: debris, dust, flashes, fire pools ----------
const r3terPN=128,r3terDN=40,r3terFN=4
const r3terPs=new Float32Array(r3terPN*16)   // x y z vx vy vz rx ry rz wx wy wz size life age _
const r3terDs=new Float32Array(r3terDN*8)    // x y z vy size life age _
const r3terFs=new Float32Array(r3terFN*6)    // x y z size life age
let r3terPi=0,r3terDi=0,r3terFi=0
function r3terPools(){
 const g=r3ter.group
 const dg=new THREE.DodecahedronGeometry(1,0)
 const debris=new THREE.InstancedMesh(dg,new THREE.MeshToonMaterial({gradientMap:r3Ramp()}),r3terPN)
 debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
 for(let i=0;i<r3terPN;i++){debris.setColorAt(i,r3terC.setRGB(1,1,1));debris.setMatrixAt(i,r3terM.makeScale(0,0,0))}
 debris.count=0;debris.visible=false;debris.frustumCulled=false;debris.name='r3ter-debris'
 const dust=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshBasicMaterial({transparent:true,opacity:.42,depthWrite:false,fog:true}),r3terDN)
 dust.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
 for(let i=0;i<r3terDN;i++){dust.setColorAt(i,r3terC.setRGB(1,1,1));dust.setMatrixAt(i,r3terM.makeScale(0,0,0))}
 dust.count=0;dust.visible=false;dust.frustumCulled=false;dust.renderOrder=2;dust.name='r3ter-dust'
 g.add(debris);g.add(dust)
 r3ter.debris=debris;r3ter.dust=dust
 r3Glow('#ffffff',1) // makes sure r3GlowTex exists
 for(let i=0;i<r3terFN;i++){
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:r3GlowTex,color:new THREE.Color('#fff0d0'),transparent:true,opacity:0,
   blending:THREE.AdditiveBlending,depthWrite:false,fog:false,toneMapped:false}))
  s.visible=false;s.renderOrder=4;g.add(s);r3ter.flash.push(s)
 }
 // fire pools: one glowing floor disc and eight flame tongues per pool (up to 6 pools)
 const pg=new THREE.PlaneGeometry(1,1);pg.rotateX(-Math.PI/2)
 const disc=new THREE.InstancedMesh(pg,new THREE.MeshBasicMaterial({map:r3GlowTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}),6)
 const fg=new THREE.ConeGeometry(1,1,5,1,true);fg.translate(0,.5,0)
 const fire=new THREE.InstancedMesh(fg,new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.FrontSide}),48)
 for(const m of [disc,fire]){
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  for(let i=0;i<m.instanceMatrix.count;i++)m.setColorAt(i,r3terC.set(m===disc?'#ff8a3a':'#c8561e'))
  m.count=0;m.visible=false;m.frustumCulled=false;m.renderOrder=3;g.add(m)
 }
 disc.name='r3ter-pooldisc';fire.name='r3ter-fire'
 r3ter.disc=disc;r3ter.fire=fire
}
function r3terRand(){return Math.random()}
// Burst of n pieces at object o (power 1 = a breakable, 1.6 = a shattered solid, .4 = a hit chip).
function r3terBurst(o,t,n,power,dustN,flash){
 const cols=t?t.cols:null,h=Math.min(o.h||40,power>1?90:50)
 for(let k=0;k<n;k++){
  const i=r3terPi,j=i*16;r3terPi=(r3terPi+1)%r3terPN
  const a=r3terRand()*6.283,sp=(50+r3terRand()*120)*power
  r3terPs[j]=o.x+Math.cos(a)*o.r*.4;r3terPs[j+1]=h*(.25+r3terRand()*.6);r3terPs[j+2]=o.y+Math.sin(a)*o.r*.4
  r3terPs[j+3]=Math.cos(a)*sp;r3terPs[j+4]=(140+r3terRand()*200)*Math.min(1.3,power);r3terPs[j+5]=Math.sin(a)*sp
  r3terPs[j+6]=r3terRand()*6;r3terPs[j+7]=r3terRand()*6;r3terPs[j+8]=r3terRand()*6
  r3terPs[j+9]=(r3terRand()-.5)*16;r3terPs[j+10]=(r3terRand()-.5)*16;r3terPs[j+11]=(r3terRand()-.5)*16
  r3terPs[j+12]=(power>1?4+r3terRand()*9:power<.5?1.6+r3terRand()*1.8:3.4+r3terRand()*4.6)
  r3terPs[j+13]=power<.5?.45:.9+r3terRand()*.5;r3terPs[j+14]=0
  if(cols)r3ter.debris.setColorAt(i,cols[k%3===2?1:0]);else r3ter.debris.setColorAt(i,r3terC.setRGB(.6,.55,.5))
 }
 if(n){r3ter.debris.instanceColor.needsUpdate=true;r3ter.pAlive=1}
 for(let k=0;k<dustN;k++){
  const i=r3terDi,j=i*8;r3terDi=(r3terDi+1)%r3terDN
  const a=k/dustN*6.283+r3terRand(),d=o.r*(.3+r3terRand()*.7)
  r3terDs[j]=o.x+Math.cos(a)*d;r3terDs[j+1]=4+r3terRand()*8;r3terDs[j+2]=o.y+Math.sin(a)*d
  r3terDs[j+3]=12+r3terRand()*20;r3terDs[j+4]=o.r*(power>1?.9:.95)*(.7+r3terRand()*.6);r3terDs[j+5]=.7+r3terRand()*.4;r3terDs[j+6]=0
  const L=terLooks[r3ter.trial]||terLooks[0]
  r3ter.dust.setColorAt(i,r3terC.set(L.debris));if(power<=1)r3terC.lerp(r3terWhite,.45),r3ter.dust.setColorAt(i,r3terC) // pale puff reads on dark floors
 }
 if(dustN){r3ter.dust.instanceColor.needsUpdate=true;r3ter.dAlive=1}
 if(flash){
  const i=r3terFi,j=i*6;r3terFi=(r3terFi+1)%r3terFN
  r3terFs[j]=o.x;r3terFs[j+1]=Math.min(60,(o.h||40)*.5);r3terFs[j+2]=o.y;r3terFs[j+3]=o.r*flash;r3terFs[j+4]=.36;r3terFs[j+5]=0
  const s=r3ter.flash[i];s.material.color.set(o.def&&o.def.effect?(terLooks[r3ter.trial]||terLooks[0]).glow:'#fff0d0')
 }
}
function r3terStepFx(dt){
 const D=r3ter.debris
 if(r3ter.pAlive){
  let top=0
  for(let i=0;i<r3terPN;i++){
   const j=i*16
   if(r3terPs[j+14]>=r3terPs[j+13]){continue}
   r3terPs[j+14]+=dt
   const age=r3terPs[j+14],life=r3terPs[j+13],sz=r3terPs[j+12]
   if(age>=life){D.setMatrixAt(i,r3terM.makeScale(0,0,0));top=Math.max(top,i+1);continue}
   r3terPs[j+4]-=760*dt
   r3terPs[j]+=r3terPs[j+3]*dt;r3terPs[j+1]+=r3terPs[j+4]*dt;r3terPs[j+2]+=r3terPs[j+5]*dt
   if(r3terPs[j+1]<sz*.6){r3terPs[j+1]=sz*.6;if(r3terPs[j+4]<0)r3terPs[j+4]*=-.32;r3terPs[j+3]*=.55;r3terPs[j+5]*=.55;r3terPs[j+9]*=.6;r3terPs[j+11]*=.6}
   r3terPs[j+6]+=r3terPs[j+9]*dt;r3terPs[j+7]+=r3terPs[j+10]*dt;r3terPs[j+8]+=r3terPs[j+11]*dt
   const k=sz*Math.min(1,(life-age)/.25)
   r3terE.set(r3terPs[j+6],r3terPs[j+7],r3terPs[j+8]);r3terQ.setFromEuler(r3terE)
   r3terM.compose(r3terP.set(r3terPs[j],r3terPs[j+1],r3terPs[j+2]),r3terQ,r3terS.set(k*1.3,k*.7,k))
   D.setMatrixAt(i,r3terM);top=i+1
  }
  D.count=top;D.visible=top>0;D.instanceMatrix.needsUpdate=true
  D.instanceMatrix.updateRange.offset=0;D.instanceMatrix.updateRange.count=top*16
  if(!top)r3ter.pAlive=0
 }
 const U=r3ter.dust
 if(r3ter.dAlive){
  let top=0
  for(let i=0;i<r3terDN;i++){
   const j=i*8
   if(r3terDs[j+6]>=r3terDs[j+5])continue
   r3terDs[j+6]+=dt
   const age=r3terDs[j+6],life=r3terDs[j+5]
   if(age>=life){U.setMatrixAt(i,r3terM.makeScale(0,0,0));top=Math.max(top,i+1);continue}
   r3terDs[j+1]+=r3terDs[j+3]*dt
   const f=age/life,k=r3terDs[j+4]*(.5+f*.9)*Math.min(1,(1-f)*3)
   r3terM.makeScale(k,k*.75,k);r3terM.setPosition(r3terDs[j],r3terDs[j+1],r3terDs[j+2])
   U.setMatrixAt(i,r3terM);top=i+1
  }
  U.count=top;U.visible=top>0;U.instanceMatrix.needsUpdate=true
  U.instanceMatrix.updateRange.offset=0;U.instanceMatrix.updateRange.count=top*16
  if(!top)r3ter.dAlive=0
 }
 for(let i=0;i<r3terFN;i++){
  const j=i*6,s=r3ter.flash[i]
  if(r3terFs[j+5]>=r3terFs[j+4]){if(s.visible)s.visible=false;continue}
  r3terFs[j+5]+=dt
  const f=Math.min(1,r3terFs[j+5]/r3terFs[j+4])
  s.visible=f<1;s.position.set(r3terFs[j],r3terFs[j+1],r3terFs[j+2])
  const k=r3terFs[j+3]*(1+f*1.4);s.scale.set(k,k,1);s.material.opacity=(1-f)*(1-f)
 }
}
function r3terStepPools(t){
 const P=ter.pools,disc=r3ter.disc,fire=r3ter.fire
 let nd=0,nf=0
 for(let k=0;k<P.length&&nd<6;k++){
  const q=P[k];if(!(q.t>0))continue
  const a=Math.min(1,q.t*2),fl=.85+.15*Math.sin(t*13+q.x)
  r3terM.makeScale(q.r*3.1*a,1,q.r*2.8*a);r3terM.setPosition(q.x,1.2,q.y)
  disc.setMatrixAt(nd++,r3terM)
  for(let m=0;m<8&&nf<48;m++){
   const ang=m*2.399+q.x*.01,d=q.r*(.15+.75*((m*.618)%1)),hh=(26+18*Math.sin(t*9+m*1.7+q.y))*a*fl,w=6+3*((m*.37)%1)
   r3terM.makeScale(w*a,Math.max(1,hh),w*a);r3terM.setPosition(q.x+Math.cos(ang)*d,0,q.y+Math.sin(ang)*d*.9)
   fire.setMatrixAt(nf++,r3terM)
  }
 }
 if(!nd&&!r3ter.poolsOn)return
 r3ter.poolsOn=nd>0
 disc.count=nd;disc.visible=nd>0;fire.count=nf;fire.visible=nf>0
 if(nd){disc.instanceMatrix.needsUpdate=true;fire.instanceMatrix.needsUpdate=true
  disc.instanceMatrix.updateRange.count=nd*16;fire.instanceMatrix.updateRange.count=nf*16}
}

// ---------- instances ----------
function r3terView(){
 const dist=r3Cam.dist||1200,asp=(r3Camera&&r3Camera.aspect)||1.6
 const hx=1.45*dist*Math.tan(r3Cam.fov*Math.PI/360)*asp+180
 r3terView.x0=r3Cam.x-hx;r3terView.x1=r3Cam.x+hx
 r3terView.y0=r3Cam.y-.75*dist-380;r3terView.y1=r3Cam.y+.42*dist+200
}
function r3terIn(o){const v=r3terView;return o.x>v.x0&&o.x<v.x1&&o.y>v.y0&&o.y<v.y1}
function r3terPlace(t,o,yaw,sx,sy,sz,tilt,flash){
 r3terE.set(0,yaw,tilt);r3terQ.setFromEuler(r3terE)
 r3terM.compose(r3terP.set(o.x,0,o.y),r3terQ,r3terS.set(sx,sy,sz))
 t.mesh.setMatrixAt(t.n,r3terM)
 const tint=.9+.16*(((o.x*.37+o.y*.71)%1+1)%1)
 r3terC.setRGB(tint*flash,tint*flash,tint*flash);t.mesh.setColorAt(t.n,r3terC)
 t.n++
}
// Solids: rewritten when ter.rev changed or the camera moved; collects the lantern lights and halos for r3world.
function r3terSolids(){
 r3terView()
 for(const t of r3ter.list)if(t.solid)t.n=0
 let nl=0,ng=0
 const lc=r3ter.lc,gl=r3ter.gl
 for(const s of ter.solids){
  if(s.shatterT>0||!r3terIn(s))continue
  const t=r3ter.types[s.type];if(!t||t.n>=t.cap)continue
  r3terPlace(t,s,s.yaw||0,1,1,1,0,1)
  const cy=Math.cos(s.yaw||0),sy=Math.sin(s.yaw||0)
  if(t.light&&nl<40){const L=t.light;lc[nl*4]=s.x+L[0]*cy+L[2]*sy;lc[nl*4+1]=L[1];lc[nl*4+2]=s.y-L[0]*sy+L[2]*cy;lc[nl*4+3]=L[3];nl++}
  for(const g of t.glows){if(ng>=60)break;gl[ng*8]=s.x+g[0]*cy+g[2]*sy;gl[ng*8+1]=g[1];gl[ng*8+2]=s.y-g[0]*sy+g[2]*cy;gl[ng*8+3]=g[3];gl[ng*8+4]=g[4];ng++}
 }
 for(const b of ter.breaks){
  if(b.deadT>0||!r3terIn(b))continue
  const t=r3ter.types[b.type];if(!t||!t.glows.length)continue
  const yaw=(b.id%16)*.39,cy=Math.cos(yaw),sy=Math.sin(yaw)
  for(const g of t.glows){if(ng>=60)break;gl[ng*8]=b.x+g[0]*cy+g[2]*sy;gl[ng*8+1]=g[1];gl[ng*8+2]=b.y-g[0]*sy+g[2]*cy;gl[ng*8+3]=g[3];gl[ng*8+4]=g[4];ng++}
 }
 for(const t of r3ter.list)if(t.solid)r3terCommit(t)
 r3ter.lcN=nl;r3ter.glN=ng;r3ter.feedDirty=true
}
function r3terCommit(t){
 const m=t.mesh;m.count=t.n;m.visible=t.n>0
 if(t.n){m.instanceMatrix.needsUpdate=true;m.instanceMatrix.updateRange.count=t.n*16;m.instanceColor.needsUpdate=true;m.instanceColor.updateRange.count=t.n*3}
}
// Breakables: also rewritten while one of them is in its hit animation (squash, wobble, white flash; darker when cracked).
function r3terBreaks(){
 for(const t of r3ter.list)if(!t.solid)t.n=0
 let anim=false
 for(const b of ter.breaks){
  if(b.deadT>0||!r3terIn(b))continue
  const t=r3ter.types[b.type];if(!t||t.n>=t.cap)continue
  const a=time-b.hitT,yaw=(b.id%16)*.39
  const dmg=.78+.22*Math.max(0,Math.min(1,b.hp/b.max))
  if(a>=0&&a<.32){
   anim=true
   const s=1-a/.32,w=Math.sin(a*48)*s
   r3terPlace(t,b,yaw,1+.16*s,1-.18*s+.06*w,1+.16*s,w*.16,dmg*(1+1.4*s*s))
  }else r3terPlace(t,b,yaw,1,1,1,0,dmg)
 }
 for(const t of r3ter.list)if(!t.solid)r3terCommit(t)
 r3ter.anim=anim
}
// Appends the terrain lanterns to r3world's light list and halo buffer (r3world resets both when it rebuilds).
function r3terFeed(){
 if(typeof r3w==='undefined'||!r3w.built||!r3w.glow)return
 const key=r3w.i0+','+r3w.i1+','+r3w.j0+','+r3w.j1
 if(key!==r3ter.wq){r3ter.wq=key;r3ter.lcBase=r3w.lcN;r3ter.glBase=r3w.glow.geometry.instanceCount;r3ter.feedDirty=true}
 if(!r3ter.feedDirty)return
 r3ter.feedDirty=false
 const lb=r3ter.lcBase,nl=Math.min(r3ter.lcN,512-lb)
 for(let i=0;i<nl*4;i++)r3w.lc[lb*4+i]=r3ter.lc[i]
 r3w.lcN=lb+Math.max(0,nl)
 const g=r3w.glow.geometry,gp=g.attributes.iPos,gc=g.attributes.iCol,gb=r3ter.glBase,ng=Math.min(r3ter.glN,gp.count-gb),lan=r3w.lanternRGB||[1,.7,.4]
 for(let k=0;k<ng;k++){
  const s=k*8,d=(gb+k)*4,x=r3ter.gl[s],z=r3ter.gl[s+2],K=r3ter.gl[s+4]
  gp.array[d]=x;gp.array[d+1]=r3ter.gl[s+1];gp.array[d+2]=z;gp.array[d+3]=r3ter.gl[s+3]
  gc.array[d]=lan[0]*K;gc.array[d+1]=lan[1]*K;gc.array[d+2]=lan[2]*K;gc.array[d+3]=((x*.37+z*.71)%7+7)%7
 }
 g.instanceCount=gb+Math.max(0,ng)
 if(ng>0){gp.needsUpdate=true;gc.needsUpdate=true}
}
function r3terHideAll(){
 for(const t of r3ter.list){t.mesh.count=0;t.mesh.visible=false}
 if(r3ter.debris){r3ter.debris.visible=false;r3ter.dust.visible=false;r3ter.disc.visible=false;r3ter.fire.visible=false;for(const s of r3ter.flash)s.visible=false}
 r3terPs.fill(0);r3terDs.fill(0);r3terFs.fill(0);r3ter.pAlive=r3ter.dAlive=0;r3ter.poolsOn=false
}

// ---------- terrain events: hit chips, breaks, shatters ----------
gameOn('terrain',(what,o)=>{
 if(!r3On||!r3ter.built||!o||(what!=='hit'&&what!=='break'&&what!=='shatter'))return
 const t=r3ter.types[o.type]
 if(what==='hit'){if(o.hp>0)r3terBurst(o,t,2,.4,0,0)}
 else if(what==='break')r3terBurst(o,t,o.size===2?16:14,1,o.size?6:8,o.size===2?6:5) // small breaks as visible as the rest
 else r3terBurst(o,t,22,1.6,8,0)
})

r3Layer({name:'terrain',order:-9,
 init(scene){
  r3ter.group=new THREE.Group();r3ter.group.name='r3terrain'
  r3terPools()
  scene.add(r3ter.group)
 },
 begin(stage){
  if(!r3ter.group.parent)r3Scene.add(r3ter.group)
  r3terHideAll()
  if(typeof ter==='undefined'||typeof terTypes==='undefined')return
  const trial=ter.on&&ter.stage!=null?ter.stage:stage
  if(!r3ter.built||r3ter.trial!==trial||r3ter.q!==r3Gfx.quality+r3Gfx.shadows){r3terBuild(trial);r3ter.q=r3Gfx.quality+r3Gfx.shadows}
  r3ter.rev=-1;r3ter.wq='';r3ter.camX=1e9
  r3Native.terrain=true
  // prewarm: one instance of every type at the origin so r3core's prewarm compiles and uploads everything
  for(const t of r3ter.list){t.mesh.count=1;t.mesh.setMatrixAt(0,r3terM.makeScale(1e-3,1e-3,1e-3));t.mesh.visible=false}
 },
 frame(dt,t){
  if(!r3ter.built||typeof ter==='undefined')return
  if(!ter.on){if(r3ter.rev!==-2){r3terHideAll();r3ter.rev=-2;r3ter.lcN=r3ter.glN=0;r3ter.feedDirty=true;r3terFeed()}return}
  if(ter.stage!==r3ter.trial){r3terHideAll();r3terBuild(ter.stage)}
  const moved=Math.abs(r3Cam.x-r3ter.camX)>80||Math.abs(r3Cam.y-r3ter.camY)>80
  if(ter.rev!==r3ter.rev||moved){
   r3ter.rev=ter.rev;r3ter.camX=r3Cam.x;r3ter.camY=r3Cam.y
   r3terSolids();r3terBreaks()
  }else if(r3ter.anim)r3terBreaks()
  r3terFeed()
  if(dt>0)r3terStepFx(Math.min(dt,.05))
  r3terStepPools(t)
 },
 end(){r3terHideAll();r3ter.rev=-1}
})
