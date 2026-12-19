// r3stage3.js — REEDMIST FERRY (stage 3, wave 7): the 3D world art registered as r3Art.stages[3]. Prefix r3s3.
// SPEC3D "Wave 7 — STAGE CONTRACT". A silver reed-marsh lake at first light: shallow standing water over mud (painted
// ground tile + sun glitter in its emissive map + an animated sheen of ripple rings and the hero's wake), lotus beds,
// reed clumps with cattails and plumes, boardwalks, moored sampans with woven awnings, stilt fishing huts with nets,
// weeping willows, cormorant perches and red paper lanterns on poles; landmarks: a three-arch stone bridge, a watch
// pavilion on stilts and a ferry landing with its paifang; the spawn is a round stone ferry platform under the 渡 emblem.
// Readability: everything flat that the fight can stand on (boardwalk decks, lotus pads, the platform, the sheen)
// stays below the 'under' paint plane (y .6), so telegraphs and zones painted there are never hidden.

const r3s3Ink='#121a18'
const r3s3Pal={stone:'#6f7a74',stoneD:'#4b5551',wood:'#4e3e30',lac:'#8c2e24',roof:'#2b3134',ridge:'#a89870',verm:'#9a3a2c',
 wall:'#8a8a7c',gold:'#c8b27a',bam:['#c8b27a','#a89260','#7d864f'],bamBase:'#3e3c2a',node:'#4a4630',
 leaf:['#7d864f','#93a061','#a89260','#62703f'],pine:['#3f5248','#4c6152','#5a7060'],bark:'#3a3028',
 bloom:['#e8a0bc','#f4c8d8','#fff2f6'],rock:'#5f6a64',rtop:'#6f7f60',grass:['#8a9a5a','#b09a64','#6f7a4a'],
 paper:'#c8402c',snow:null,ink:r3s3Ink,iron:'#2a2a28'}

// ---------- instanced prop types (r3wDefs format; built with the r3world geometry helpers at run start) ----------
const r3s3Defs={
 // Red paper lantern hung from a bamboo pole in a ring of stones: the stage's lamp (the 4 lantern slots per tile).
 s3lamp:{h:160,sway:0,fade:[70,170],shadow:'big',ink:1.1,cap:60,light:[26,110,0],glows:[[26,110,0,170,.85]],build(P,rnd,b){
  for(let i=0;i<5;i++){const a=i/5*6.28+rnd();r3wAdd(b,r3wBlob(rnd,.4,0),P.rock,r3wTRS(Math.cos(a)*11,2,Math.sin(a)*11,0,rnd()*3,0,[8,5,7]),{jit:rnd})}
  r3wAdd(b,new THREE.CylinderGeometry(4.2,5,22,6),P.wood,r3wTRS(0,11,0))
  r3wAdd(b,new THREE.CylinderGeometry(2.3,2.9,150,6),'#8a7a52',r3wTRS(0,75,0))
  for(let y=34;y<150;y+=29)r3wAdd(b,new THREE.CylinderGeometry(3.1,3.1,2,6),'#5e5034',r3wTRS(0,y,0))
  r3wSeg(b,-4,146,0,34,138,0,2.6,'#8a7a52')
  r3wAdd(b,new THREE.CylinderGeometry(.6,.6,14,4),'#1a1414',r3wTRS(26,132,0))
  r3wAdd(b,new THREE.CylinderGeometry(6,7,3,8),'#1e1a18',r3wTRS(26,125,0))
  r3wAdd(b,new THREE.SphereGeometry(12,10,7),P.paper,r3wTRS(26,110,0,0,0,0,[1,1.25,1]),{glow:.85})
  r3wAdd(b,new THREE.CylinderGeometry(5.5,5.5,3,8),'#1e1a18',r3wTRS(26,95,0))
  r3wAdd(b,new THREE.CylinderGeometry(1,2.4,12,6),P.lac,r3wTRS(26,87,0))
  return b
 }},
 // Reed clump: ~44 bent straw blades (some with feathery plumes, some with a long peeling leaf) and a few cattails.
 s3reeds:{h:190,sway:10,fade:[90,220],shadow:'small',ink:.6,cap:240,build(P,rnd,b){
  const tc=new THREE.Color(),dk=new THREE.Color('#3a3a28')
  r3wAdd(b,r3wBlob(rnd,.35,1),'#3a3a2c',r3wTRS(0,-1,0,0,0,0,[32,6,26]))
  for(let i=0;i<44;i++){
   const a=rnd()*6.2832,d=Math.sqrt(rnd())*30,x=Math.cos(a)*d,z=Math.sin(a)*d
   const H=105+rnd()*85,yaw=Math.atan2(x,z)+(rnd()-.5)*.9,lean=.04+rnd()*.16+d/30*.14,bend=.12+rnd()*.3
   const S=r3wMul(r3wTRS(x,0,z,0,yaw,0),r3wTRS(0,0,0,lean,0,0))
   const h1=H*.58,h2=H*.46,c=P.bam[(rnd()*3)|0]
   tc.set(c).lerp(dk,.5)
   r3wAdd(b,new THREE.CylinderGeometry(.9,1.4,h1,3,1,true),'#'+tc.getHexString(),r3wMul(S,r3wTRS(0,h1/2,0)))
   r3wAdd(b,new THREE.ConeGeometry(.9,h2,3,1,true),c,r3wMul(S,r3wMul(r3wTRS(0,h1,0,bend,0,0),r3wTRS(0,h2/2,0))))
   if(rnd()<.55){
    const ly=h1*(.35+rnd()*.5),L=30+rnd()*26,la=rnd()*6.28
    const M=r3wMul(S,r3wMul(r3wTRS(0,ly,0,0,la,0),r3wMul(r3wTRS(0,0,0,.7+rnd()*.5,0,0),r3wTRS(0,L/2,0,0,0,0,[1,1,.3]))))
    r3wAdd(b,new THREE.ConeGeometry(2,L,3,1,true),P.leaf[i%4],M,{glow:-1})
   }
   if(rnd()<.3){
    const M=r3wMul(S,r3wMul(r3wTRS(0,h1,0,bend,0,0),r3wTRS(0,h2*.92,0,.25,0,0,[3.2,13,3.2])))
    r3wAdd(b,new THREE.OctahedronGeometry(1,0),i%2?'#d9c9a2':'#b49c74',M)
   }
  }
  for(let i=0;i<4;i++){
   const a=rnd()*6.28,d=8+rnd()*20,x=Math.cos(a)*d,z=Math.sin(a)*d,H=110+rnd()*30
   const S=r3wTRS(x,0,z,(rnd()-.5)*.16,0,(rnd()-.5)*.16)
   r3wAdd(b,new THREE.CylinderGeometry(.8,1,H,4),'#5a6438',r3wMul(S,r3wTRS(0,H/2,0)))
   r3wAdd(b,new THREE.CylinderGeometry(2.6,2.6,17,6),'#4a2e1c',r3wMul(S,r3wTRS(0,H-12,0)))
   r3wAdd(b,new THREE.ConeGeometry(.6,9,4),'#5a6438',r3wMul(S,r3wTRS(0,H,0)))
  }
  return b
 }},
 // Lotus bed: notched floating pads, two emergent leaves, pink flowers and a seed pod (all low; pads below y .4).
 s3lotus:{h:16,sway:0,fade:[0,1],shadow:false,ink:0,cap:260,build(P,rnd,b){
  const pads=['#4c6a46','#66855a','#5a7a4e','#425f40']
  for(let i=0;i<12;i++){
   const a=rnd()*6.2832,d=Math.sqrt(rnd())*36,r=6+rnd()*9
   r3wAdd(b,new THREE.CircleGeometry(r,10,.25,6),pads[i%4],r3wTRS(Math.cos(a)*d,.2+rnd()*.18,Math.sin(a)*d,-Math.PI/2,0,rnd()*6.28),{jit:rnd})
  }
  for(let i=0;i<2;i++){
   const a=rnd()*6.28,d=10+rnd()*20,x=Math.cos(a)*d,z=Math.sin(a)*d,h=14+rnd()*10
   r3wAdd(b,new THREE.CylinderGeometry(.5,.7,h,4),'#5a6e3e',r3wTRS(x,h/2,z))
   r3wAdd(b,new THREE.ConeGeometry(9,3.5,10),'#6f8e5c',r3wTRS(x,h+1,z,Math.PI+(rnd()-.5)*.5,0,(rnd()-.5)*.5))
  }
  const nf=rnd()<.6?2:1
  for(let f=0;f<nf;f++){
   const a=rnd()*6.28,d=6+rnd()*24,x=Math.cos(a)*d,z=Math.sin(a)*d,h=8+rnd()*8
   r3wAdd(b,new THREE.CylinderGeometry(.5,.6,h,4),'#5a6e3e',r3wTRS(x,h/2,z))
   for(let k=0;k<8;k++){
    const M=r3wMul(r3wTRS(x,h,z,0,k/8*6.28+(k&1)*.2,0),r3wTRS(0,0,0,k&1?.78:.42,0,0))
    r3wAdd(b,new THREE.SphereGeometry(1,5,3),k&1?P.bloom[1]:P.bloom[0],r3wMul(M,r3wTRS(0,5,0,0,0,0,[2.6,5.5,1.3])),{glow:.18})
   }
   r3wAdd(b,new THREE.CylinderGeometry(1.8,1.4,1.6,8),'#e8c860',r3wTRS(x,h+1.5,z),{glow:.3})
  }
  {const a=rnd()*6.28,x=Math.cos(a)*20,z=Math.sin(a)*20
   r3wAdd(b,new THREE.CylinderGeometry(.5,.6,18,4),'#5a6e3e',r3wTRS(x,9,z))
   r3wAdd(b,new THREE.CylinderGeometry(3.6,2,4,8),'#7d8a50',r3wTRS(x,19,z))}
  return b
 }},
 // Boardwalk segment (60 x 360 along z): weathered planks just above the water, two rows of stilt posts, a rope rail.
 s3walk:{h:20,sway:0,fade:[0,1],shadow:'big',ink:.8,flat:true,cap:40,build(P,rnd,b){
  const cols=['#7a6a52','#6c5e48','#5e503e','#857358']
  for(let z=-180;z<180;z+=14){
   if(rnd()<.05)continue
   r3wAdd(b,new THREE.BoxGeometry(60+(rnd()-.5)*6,.3,12.4),cols[(rnd()*4)|0],r3wTRS((rnd()-.5)*3,.14+rnd()*.05,z+7,0,(rnd()-.5)*.04,0),{jit:rnd})
  }
  let pz=0,py=0
  for(let z=-160;z<=160;z+=80)for(const x of [-33,33]){
   const h=14+rnd()*8
   r3wAdd(b,new THREE.CylinderGeometry(2.6,3.2,h,6),P.wood,r3wTRS(x,h/2-1,z+(rnd()-.5)*4,(rnd()-.5)*.08,0,(rnd()-.5)*.08))
   if(x<0){if(z>-160)r3wSeg(b,x,py,pz,x,h-3,z,.9,'#8a7a5a');pz=z;py=h-3}
  }
  return b
 }},
 // Moored sampan: black-lacquer hull, woven-bamboo arched awning with ribs and a red cord, a pole stuck upright, a stern lantern.
 s3sampan:{h:60,sway:1,fade:[90,200],shadow:'big',ink:1.1,flat:true,cap:30,glows:[[0,32,-104,80,.55]],build(P,rnd,b){
  const hull='#2a2622',rim='#3e352c',rib='#3a2c1e'
  r3wAdd(b,new THREE.SphereGeometry(1,14,5,0,6.2832,Math.PI/2,Math.PI/2),hull,r3wTRS(0,7,0,0,0,0,[31,17,108]))
  r3wAdd(b,new THREE.CircleGeometry(1,16),'#4a3a2a',r3wTRS(0,5.5,0,-Math.PI/2,0,0,[28,104,1]))
  let px=0,pz=0
  for(let i=0;i<=18;i++){const a=i/18*6.2832,x=Math.sin(a)*31,z=Math.cos(a)*108;if(i)r3wSeg(b,px,8,pz,x,8,z,2.8,rim);px=x;pz=z}
  r3wSeg(b,0,6,100,0,21,122,5,hull);r3wSeg(b,0,6,-100,0,25,-124,5,hull)
  r3wAdd(b,new THREE.CylinderGeometry(24,24,92,10,1,true,-Math.PI/2,Math.PI),'#6a5636',r3wTRS(0,12,-4,-Math.PI/2,0,0),{jit:rnd})
  for(const z of [-46,-20,12,38])r3wAdd(b,new THREE.TorusGeometry(24.6,.9,3,10,Math.PI),rib,r3wTRS(0,12,z))
  r3wAdd(b,new THREE.TorusGeometry(25,.8,3,10,Math.PI),'#b8352a',r3wTRS(0,12,-4))
  r3wSeg(b,14,-6,-92,20,196,-100,3,'#6a5a3a')
  r3wSeg(b,16,34,-48,19,150,-98,.7,'#b8352a')
  r3wSeg(b,0,8,-100,0,44,-103,1.6,rib)
  r3wAdd(b,new THREE.SphereGeometry(6,8,6),P.paper,r3wTRS(0,32,-104,0,0,0,[1,1.25,1]),{glow:.85})
  r3wAdd(b,new THREE.CylinderGeometry(8,6,10,8),'#8a7650',r3wTRS(0,11,66),{jit:rnd})
  r3wAdd(b,new THREE.TorusGeometry(6,1.4,4,10),'#9a8a62',r3wTRS(9,7,-70,Math.PI/2,0,0))
  return b
 }},
 // Stilt fishing hut: posts and braces, plank floor with a porch, woven reed walls in a timber frame, thatched hip
 // roof, a net hung between two poles and a paper lantern by the door.
 s3hut:{h:200,sway:0,fade:[120,250],shadow:'big',ink:1.2,flat:true,cap:12,light:[0,84,64],glows:[[0,84,64,140,.8]],build(P,rnd,b){
  const W=P.wood,dark='#2e241c',net='#2a2a24'
  for(const x of [-62,-21,21,62])for(const z of [-46,0,46])r3wAdd(b,new THREE.CylinderGeometry(3,3.6,48,6),W,r3wTRS(x+(rnd()-.5)*4,20,z+(rnd()-.5)*4,(rnd()-.5)*.06,0,(rnd()-.5)*.06))
  for(const z of [-46,46]){r3wSeg(b,-62,4,z,-21,38,z,2.2,W);r3wSeg(b,21,38,z,62,4,z,2.2,W)}
  r3wAdd(b,new THREE.BoxGeometry(146,4,128),'#6c5e48',r3wTRS(0,44,10),{jit:rnd})
  r3wAdd(b,new THREE.BoxGeometry(122,56,84),'#9a8660',r3wTRS(0,74,-12),{jit:rnd})
  for(let y=56;y<100;y+=11)r3wAdd(b,new THREE.BoxGeometry(123,1.6,85),'#7a6848',r3wTRS(0,y,-12))
  for(const [x,z] of [[-61,-54],[61,-54],[-61,30],[61,30]])r3wAdd(b,new THREE.BoxGeometry(6,60,6),dark,r3wTRS(x,74,z))
  r3wAdd(b,new THREE.BoxGeometry(126,5,88),dark,r3wTRS(0,101,-12))
  r3wAdd(b,new THREE.BoxGeometry(26,40,2),'#1c1612',r3wTRS(-18,67,30.5))
  r3wAdd(b,new THREE.BoxGeometry(24,16,2),'#241c16',r3wTRS(32,78,30.5))
  for(const x of [26,32,38])r3wAdd(b,new THREE.BoxGeometry(1.4,16,2.6),dark,r3wTRS(x,78,30.5))
  r3wAdd(b,r3wRoof(4,72,46,6,56),'#8a7650',r3wTRS(0,102,-12),{jit:rnd})
  r3wAdd(b,new THREE.BoxGeometry(70,6,9),'#5e4c30',r3wTRS(0,146,-12))
  r3wSeg(b,-72,56,74,72,56,74,2,W)
  for(const x of [-72,-36,36,72])r3wSeg(b,x,46,74,x,58,74,2.4,W)
  const nx=88
  r3wSeg(b,nx,-4,-44,nx+4,170,-46,3,W);r3wSeg(b,nx,-4,40,nx+4,160,42,3,W);r3wSeg(b,nx+4,150,-46,nx+4,150,42,2,W)
  for(let k=0;k<8;k++){const z=-40+k*11;r3wSeg(b,nx+4,150,z,nx+4+(rnd()-.5)*4,62+Math.sin(k)*4,z,.9,net)}
  for(let k=0;k<6;k++){const y=70+k*14;r3wSeg(b,nx+4,y,-42,nx+4,y-2,40,.8,net)}
  r3wSeg(b,0,101,32,0,96,64,1.4,dark)
  r3wAdd(b,new THREE.SphereGeometry(8,8,6),P.paper,r3wTRS(0,84,64,0,0,0,[1,1.25,1]),{glow:.85})
  return b
 }},
 // Weeping willow: a bent three-part trunk, arching branches with leaf masses, ~54 hanging strands (flutter, no ink).
 s3willow:{h:300,sway:6,fade:[130,300],shadow:'big',ink:1,cap:24,build(P,rnd,b){
  const leaf=['#7f9a6a','#93ad7c','#6a845a','#a2b886']
  let M=r3wTRS(0,0,0)
  const tops=[]
  for(const [r0,r1,h,tz,tx] of [[14,10,100,.16,.05],[10,7,80,-.22,.1],[7,4.5,50,.1,-.15]]){
   const S=r3wMul(M,r3wTRS(0,0,0,tx,0,tz))
   r3wAdd(b,new THREE.CylinderGeometry(r1,r0,h,7),P.bark,r3wMul(S,r3wTRS(0,h/2,0)))
   M=r3wMul(S,r3wTRS(0,h,0));tops.push(M.clone())
  }
  for(let i=0;i<4;i++){const a=i/4*6.28+rnd();r3wAdd(b,r3wBlob(rnd,.3,0),P.bark,r3wTRS(Math.cos(a)*12,3,Math.sin(a)*12,0,a,0,[12,6,7]))}
  const anchors=[],v=new THREE.Vector3()
  for(let i=0;i<7;i++){
   const a=i/7*6.28+rnd()*.6,L=50+rnd()*40
   const B=r3wMul(tops[1+(i%2)],r3wMul(r3wTRS(0,-10*(i%2),0,0,a,0),r3wTRS(0,0,0,.9+rnd()*.4,0,0)))
   r3wAdd(b,new THREE.CylinderGeometry(1.6,3.4,L,5),P.bark,r3wMul(B,r3wTRS(0,L/2,0)))
   const e=v.set(0,L,0).applyMatrix4(B).clone();anchors.push(e)
   r3wAdd(b,r3wBlob(rnd,.35),leaf[i%4],r3wTRS(e.x,e.y+4,e.z,0,rnd()*3,0,[30,14,26]),{jit:rnd})
  }
  v.setFromMatrixPosition(tops[2])
  r3wAdd(b,r3wBlob(rnd,.3),leaf[2],r3wTRS(v.x,v.y+8,v.z,0,0,0,[44,22,40]),{jit:rnd})
  for(let i=0;i<54;i++){
   const A=anchors[i%anchors.length],a=rnd()*6.28,r=rnd()*26
   const y=A.y+(rnd()-.3)*10,yEnd=Math.max(28,y-70-rnd()*90)
   r3wAdd(b,new THREE.BoxGeometry(2.6,y-yEnd,.8),leaf[i%4],r3wTRS(A.x+Math.cos(a)*r,(y+yEnd)/2,A.z+Math.sin(a)*r,(rnd()-.5)*.12,rnd()*3,(rnd()-.5)*.12),{glow:-1})
  }
  return b
 }},
 // Cormorant perches: three weathered posts with rope lashings; two dark fishing birds, one drying its wings.
 s3perch:{h:110,sway:0,fade:[70,160],shadow:'big',ink:1.2,flat:true,cap:30,build(P,rnd,b){
  const bird='#1d2024',bird2='#2a2e30'
  const posts=[[0,0,92],[30,18,72],[-26,22,54]]
  for(let i=0;i<posts.length;i++){
   const [x,z,h]=posts[i]
   r3wAdd(b,new THREE.CylinderGeometry(4.4,5.6,h+8,6),P.wood,r3wTRS(x,h/2-4,z,(rnd()-.5)*.1,0,(rnd()-.5)*.1),{jit:rnd})
   r3wAdd(b,new THREE.CylinderGeometry(4.9,4.9,2.4,6),'#8a7650',r3wTRS(x,h*.55,z))
   if(i<2){
    const by=h+9
    r3wAdd(b,r3wBlob(rnd,.15,1),bird,r3wTRS(x,by,z,.3,0,0,[6.5,11,6.5]))
    r3wSeg(b,x,by+7,z+3,x,by+15,z+5,3,bird)
    r3wAdd(b,new THREE.SphereGeometry(3.4,6,4),bird2,r3wTRS(x,by+17,z+6))
    r3wAdd(b,new THREE.ConeGeometry(1.1,8,4),'#c8a040',r3wTRS(x,by+16.5,z+11,Math.PI/2,0,0))
    r3wAdd(b,new THREE.BoxGeometry(5,1,9),bird,r3wTRS(x,by-9,z-6,.9,0,0))
    if(i===0)for(const s of [-1,1])r3wAdd(b,new THREE.BoxGeometry(18,10,1.2),bird2,r3wTRS(x+s*11,by+4,z-1,0,s*.35,s*.25))
   }
  }
  return b
 }},
 // Landmark: three-arch stone bridge (span ~480 with its steps, rise 66) with a balustrade and arch-ring stones.
 s3bridge:{h:100,sway:0,fade:[160,320],shadow:'big',ink:1.3,flat:true,cap:4,build(P,rnd,b){
  const L=214,rise=66,Wd=62,st='#7a847e',stD='#5f6864',pave='#8a928c'
  const top=x=>rise*(1-Math.pow(x/(L+26),2))
  const open=x=>{const ax=Math.abs(x);if(ax<56)return Math.sqrt(56*56-ax*ax);const d=ax-146;if(Math.abs(d)<42)return Math.sqrt(42*42-d*d);return 0}
  const dx=10
  for(let x=-L;x<L;x+=dx){
   const xc=x+dx/2,yt=top(xc)-4,yb=open(xc),y0=yb?yb:-6
   if(yt-y0>1)r3wAdd(b,new THREE.BoxGeometry(dx+.3,yt-y0,Wd-6),rnd()<.5?st:stD,r3wTRS(xc,(yt+y0)/2,0),{jit:rnd})
   const x1=x+dx,ya=top(x),yb2=top(x1),len=Math.hypot(dx,yb2-ya),ang=Math.atan2(yb2-ya,dx)
   r3wAdd(b,new THREE.BoxGeometry(len+.4,5,Wd),pave,r3wTRS(xc,(ya+yb2)/2-1.5,0,0,0,ang),{jit:rnd})
   for(const s of [-1,1])r3wAdd(b,new THREE.BoxGeometry(len+.4,9,4),st,r3wTRS(xc,(ya+yb2)/2+5,s*(Wd/2-2),0,0,ang))
   if(((x+L)/dx|0)%4===0)for(const s of [-1,1]){
    r3wAdd(b,new THREE.BoxGeometry(6,16,6),stD,r3wTRS(x,ya+8,s*(Wd/2-2)))
    r3wAdd(b,new THREE.SphereGeometry(3.6,6,4),st,r3wTRS(x,ya+18,s*(Wd/2-2)))
   }
  }
  for(const [cx,r] of [[0,56],[-146,42],[146,42]])for(const s of [-1,1])r3wAdd(b,new THREE.TorusGeometry(r+2.5,3,4,14,Math.PI),st,r3wTRS(cx,0,s*(Wd/2-3)))
  for(const s of [-1,1])for(let k=0;k<3;k++){const h=top(L)-3-k*3.6;r3wAdd(b,new THREE.BoxGeometry(12,h,Wd-4),stD,r3wTRS(s*(L+6+k*12),h/2-1,0),{jit:rnd})}
  for(const x of [-80,80,-200,200])for(const s of [-1,1])r3wAdd(b,r3wBlob(rnd,.4,0),'#5e7050',r3wTRS(x+(rnd()-.5)*20,2,s*(Wd/2-2),0,rnd()*3,0,[16,4,6]))
  return b
 }},
 // Landmark: two-storey watch pavilion on stilts with tiled roofs, a lattice back wall and two red lanterns.
 s3watch:{h:300,sway:0,fade:[150,300],shadow:'big',ink:1.3,flat:true,cap:4,light:[0,124,46],glows:[[-40,122,46,140,.8],[40,122,46,140,.8]],build(P,rnd,b){
  const W=P.wood,V=P.verm,R=P.roof
  for(const x of [-48,0,48])for(const z of [-48,0,48])r3wAdd(b,new THREE.CylinderGeometry(3.6,4.4,70,6),W,r3wTRS(x+(rnd()-.5)*3,31,z+(rnd()-.5)*3))
  for(const s of [-48,48]){r3wSeg(b,-48,6,s,0,52,s,2.2,W);r3wSeg(b,0,52,s,48,6,s,2.2,W);r3wSeg(b,s,6,-48,s,52,0,2.2,W);r3wSeg(b,s,52,0,s,6,48,2.2,W)}
  r3wAdd(b,new THREE.BoxGeometry(128,6,128),'#6c5e48',r3wTRS(0,66,0))
  for(const [x,z] of [[-44,-44],[44,-44],[-44,44],[44,44]])r3wAdd(b,new THREE.CylinderGeometry(3.6,4,70,8),V,r3wTRS(x,104,z))
  for(const [x0,z0,x1,z1] of [[-44,44,44,44],[44,-44,44,44],[-44,-44,-44,44]])r3wSeg(b,x0,80,z0,x1,80,z1,2.4,V)
  for(const [x0,z0,x1,z1] of [[-44,44,44,44],[44,-44,44,44],[-44,-44,-44,44],[-44,-44,44,-44]])r3wSeg(b,x0,136,z0,x1,136,z1,4,W)
  r3wAdd(b,new THREE.BoxGeometry(86,52,3),'#4a3426',r3wTRS(0,100,-44))
  for(let k=-3;k<=3;k++)r3wAdd(b,new THREE.BoxGeometry(1.6,52,4),'#2a1e16',r3wTRS(k*12,100,-44))
  r3wAdd(b,new THREE.BoxGeometry(96,6,96),W,r3wTRS(0,140,0))
  r3wAdd(b,r3wRoof(4,96,36,14),R,r3wTRS(0,142,0));r3wRidges(b,4,96,36,14,142,P.ridge,2.2)
  r3wAdd(b,new THREE.BoxGeometry(58,44,58),'#8a6a48',r3wTRS(0,186,0))
  for(const [x,z] of [[-30,-30],[30,-30],[-30,30],[30,30]])r3wAdd(b,new THREE.BoxGeometry(5,46,5),V,r3wTRS(x,186,z))
  r3wAdd(b,new THREE.BoxGeometry(30,18,2),'#2a1e16',r3wTRS(0,190,29.5))
  r3wAdd(b,new THREE.BoxGeometry(66,5,66),W,r3wTRS(0,210,0))
  r3wAdd(b,r3wRoof(4,64,44,12),R,r3wTRS(0,212,0));r3wRidges(b,4,64,44,12,212,P.ridge,2)
  r3wAdd(b,new THREE.SphereGeometry(5,8,6),P.ridge,r3wTRS(0,260,0));r3wAdd(b,new THREE.ConeGeometry(2.6,16,6),P.ridge,r3wTRS(0,272,0))
  for(const x of [-12,12])r3wSeg(b,x,0,98,x,68,62,2.2,W)
  for(let k=1;k<7;k++){const t=k/7;r3wAdd(b,new THREE.BoxGeometry(24,1.6,2),W,r3wTRS(0,68*t,98-36*t))}
  for(const x of [-40,40]){r3wSeg(b,x,136,46,x,129,46,.8,'#1a1414');r3wAdd(b,new THREE.SphereGeometry(7,8,6),P.paper,r3wTRS(x,122,46,0,0,0,[1,1.25,1]),{glow:.85})}
  return b
 }}
}

// ---------- ground tile: shallow water over mud ----------
// Paints the seamless 1024-unit tile; returns the emissive canvas (sun glitter, shimmered by the ground shader).
function r3s3Ground(g,T,rnd,o){
 const wrap=o.wrap
 g.fillStyle='#46585a';g.fillRect(0,0,T,T)
 const soft=(x,y,r,rgb,a)=>wrap(T,x,y,r,(sx,sy)=>{const gr=g.createRadialGradient(sx,sy,0,sx,sy,r);gr.addColorStop(0,'rgba('+rgb+','+a+')');gr.addColorStop(1,'rgba('+rgb+',0)');g.fillStyle=gr;g.fillRect(sx-r,sy-r,2*r,2*r)})
 // depth: darker channels and pools, paler shallows
 for(let i=0;i<14;i++)soft(rnd()*T,rnd()*T,110+rnd()*190,'28,40,42',.5)
 for(let i=0;i<10;i++)soft(rnd()*T,rnd()*T,90+rnd()*150,'112,128,122',.32)
 // mud flats: clustered warm-grey shallows with a darker wet rim and cut-reed stubble
 for(let i=0;i<4;i++){
  const cx=rnd()*T,cy=rnd()*T
  for(let k=0;k<12;k++){const x=cx+(rnd()-.5)*240,y=cy+(rnd()-.5)*150,r=26+rnd()*54;soft(x,y,r*1.25,'40,44,38',.35);soft(x,y,r,'98,92,74',.6)}
  for(let k=0;k<60;k++){const x=cx+(rnd()-.5)*220,y=cy+(rnd()-.5)*120,a=-1.2+rnd()*.5
   wrap(T,x,y,12,(sx,sy)=>{g.strokeStyle='rgba(60,56,40,.55)';g.lineWidth=1.2;g.beginPath();g.moveTo(sx,sy);g.lineTo(sx+Math.cos(a)*6,sy+Math.sin(a)*6);g.stroke()})}
 }
 // the sky reflected in the water: long faint horizontal streaks
 for(let i=0;i<520;i++){const x=rnd()*T,y=rnd()*T,w=30+rnd()*150,h=1+rnd()*2.4,a=(.04+rnd()*.08).toFixed(3)
  wrap(T,x,y,w,(sx,sy)=>{g.fillStyle='rgba(206,218,210,'+a+')';g.beginPath();g.ellipse(sx,sy,w/2,h,0,0,7);g.fill()})}
 // ripple rings
 for(let i=0;i<46;i++){const x=rnd()*T,y=rnd()*T,n=2+(rnd()*3|0),r0=6+rnd()*10
  wrap(T,x,y,r0+n*12+4,(sx,sy)=>{g.lineWidth=1.3;for(let k=0;k<n;k++){g.strokeStyle='rgba(205,218,212,'+(.2-k*.05).toFixed(2)+')';g.beginPath();g.arc(sx,sy,r0+k*11,0,7);g.stroke()}})}
 // duckweed rafts and floating reed leaves
 for(let i=0;i<34;i++){const cx=rnd()*T,cy=rnd()*T,n=30+rnd()*60
  for(let k=0;k<n;k++){const x=cx+(rnd()-.5)*90*Math.sqrt(rnd()),y=cy+(rnd()-.5)*60*Math.sqrt(rnd()),r=1.2+rnd()*2,c=k&1?'rgba(108,138,72,.7)':'rgba(140,160,84,.6)'
   wrap(T,x,y,6,(sx,sy)=>{g.fillStyle=c;g.beginPath();g.arc(sx,sy,r,0,7);g.fill()})}}
 const lc=['rgba(176,154,100,.6)','rgba(140,128,84,.55)','rgba(110,122,70,.5)']
 for(let i=0;i<180;i++){const x=rnd()*T,y=rnd()*T,a=rnd()*6.28;wrap(T,x,y,12,(sx,sy)=>{g.fillStyle=lc[i%3];g.beginPath();g.ellipse(sx,sy,8,1.6,a,0,7);g.fill()})}
 // fine grain
 for(let i=0;i<12000;i++){g.fillStyle=rnd()<.5?'rgba(220,230,222,.045)':'rgba(16,26,26,.09)';g.fillRect(rnd()*T,rnd()*T,1+rnd()*5,1+rnd()*1.2)}
 // emissive: loose clusters of sun glitter
 const ep=Math.max(256,(o.px||1024)/2|0),em=document.createElement('canvas');em.width=em.height=ep
 const e=em.getContext('2d');e.fillStyle='#000';e.fillRect(0,0,ep,ep);e.setTransform(ep/T,0,0,ep/T,0,0)
 for(let i=0;i<9;i++){const cx=rnd()*T,cy=rnd()*T
  for(let k=0;k<70;k++){const x=cx+(rnd()-.5)*260,y=cy+(rnd()-.5)*120,w=2+rnd()*9,a=(.18+rnd()*.4).toFixed(2)
   wrap(T,x,y,w,(sx,sy)=>{e.fillStyle='rgba(255,244,228,'+a+')';e.fillRect(sx-w/2,sy-.6,w,1.2)})}}
 return em
}

// ---------- garden island recipes (one per 960-unit tile, centred on its (+,+) corner) ----------
function r3s3Island(c){
 const ix=c.ix,iz=c.iz,rnd=c.rnd,put=c.put,tuft=c.tuft,R=()=>rnd()*6.28,J=k=>(rnd()-.5)*k
 const cx=ix-480,cz=iz-480,spawn=c.ti===0&&c.tj===0,low=c.quality==='low'
 const lotus=(x,z,n,rad)=>{for(let i=0;i<n;i++){const a=R(),d=Math.sqrt(rnd())*rad;put('s3lotus',x+Math.cos(a)*d,z+Math.sin(a)*d,R(),.7+rnd()*.6,1,.85+rnd()*.3)}}
 const reeds=(x,z,n,rx,rz)=>{for(let i=0;i<n;i++){const a=R(),d=Math.sqrt(rnd());put('s3reeds',x+Math.cos(a)*d*rx,z+Math.sin(a)*d*rz,R(),.8+rnd()*.4,.8+rnd()*.35,.85+rnd()*.3)}}
 // open-water lotus beds anywhere in the tile (flat, so they never hide the fight; never on the spawn platform)
 for(let i=0;i<(low?2:3);i++){const x=cx+J(860),z=cz+J(860);if(Math.hypot(x-cx,z-cz)>(spawn?330:200))lotus(x,z,2+(rnd()*3|0),60)}
 if(spawn){
  // the ferry landing: a boardwalk from the platform to the paifang r3world puts at z -480, two moored sampans
  put('s3walk',cx,cz-420,0,1)
  put('s3sampan',cx+80,cz-440,.06,1);put('s3sampan',cx-82,cz-372,Math.PI-.05,.95)
  reeds(ix-20,iz-40,5,110,170);lotus(ix+40,iz+150,4,80);put('s3perch',ix+70,iz+60,R(),.9);tuft(ix,iz,160,10)
  return
 }
 const roll=rnd()
 if(roll<.04){ // landmark: stone arch bridge between two reed banks
  put('s3bridge',ix,iz-10,Math.PI/2+J(.16),1)
  reeds(ix-70,iz-250,2,40,30);reeds(ix+70,iz+230,2,40,30);lotus(ix+90,iz,4,70);lotus(ix-90,iz+40,3,60);tuft(ix,iz,200,8)
 }else if(roll<.075){ // landmark: watch pavilion on stilts with a walk leading in
  put('s3watch',ix,iz-110,J(.2),1);put('s3walk',ix,iz+100,0,1)
  reeds(ix-110,iz-200,3,40,60);put('s3lamp',ix+60,iz+60,Math.PI,1);lotus(ix-90,iz+120,3,60)
 }else if(roll<.11){ // landmark: a second ferry landing with its gate
  put('gate',ix,iz-150,0,.85);put('s3walk',ix,iz+10,0,1);put('s3walk',ix,iz-330,0,1)
  put('s3sampan',ix+86,iz+40,J(.2),1);put('s3sampan',ix-84,iz+150,Math.PI+J(.2),.95);lotus(ix+60,iz+240,3,60)
 }else{
  const r2=(roll-.11)/.89
  if(r2<.35){ // reeds, cattails and lotus
   reeds(ix,iz-30,(low?5:6)+(rnd()*5|0),120,200);lotus(ix+J(120),iz+170,4,90)
   if(rnd()<.5)put('rocks',ix+J(160),iz+200+J(40),R(),.6+rnd()*.4);tuft(ix,iz,170,14)
  }else if(r2<.55){ // boardwalk with a sampan at its end
   const rot=J(.5),s=Math.sin(rot),co=Math.cos(rot)
   put('s3walk',ix,iz,rot,1);put('s3sampan',ix+s*130+co*80,iz+co*130-s*80,rot+J(.3),.95)
   reeds(ix-100,iz-170,3,60,70);lotus(ix+90,iz-120,3,60);tuft(ix-60,iz+120,60,6)
  }else if(r2<.7){ // stilt fishing hut, its walk, a lantern and a boat
   put('s3hut',ix,iz-130,J(.3),1);put('s3walk',ix,iz+100,0,1);put('s3lamp',ix+60,iz+150,0,1)
   put('s3sampan',ix-110,iz+40,J(.4),.95);reeds(ix+110,iz-210,2,40,40);lotus(ix+80,iz+220,3,60)
  }else if(r2<.85){ // weeping willow over rocks and reeds
   put('s3willow',ix+J(40),iz-90,R(),.9+rnd()*.25);put('rocks',ix+60,iz+30,R(),.9);put('rocks',ix-50,iz+150,R(),.6)
   reeds(ix-70,iz+120,2,50,50);lotus(ix+60,iz+180,3,70);tuft(ix,iz,150,10)
  }else{ // cormorant posts in a lotus bed
   put('s3perch',ix+J(60),iz+J(100),R(),1);put('s3perch',ix+J(100),iz-170,R(),.85)
   lotus(ix,iz+40,6,140);reeds(ix+100,iz+200,1,20,20)
  }
 }
}

// ---------- set pieces built at run start: the spawn platform and the animated water sheen ----------
function r3s3PlatformTex(px){
 const cv=document.createElement('canvas');cv.width=cv.height=px
 const g=cv.getContext('2d'),rnd=r3wRng(3303),R=262,k=px/(2*R)
 g.setTransform(k,0,0,k,px/2,px/2)
 g.fillStyle='#2c3432';g.beginPath();g.arc(0,0,R,0,7);g.fill()
 const rings=[[0,38,1],[38,84,8],[84,128,14],[128,170,19],[170,212,24],[212,246,30],[246,262,44]]
 for(const [r0,r1,n] of rings){
  const off=r0*.013
  for(let i=0;i<n;i++){
   const a0=i/n*6.2832+off+.008,a1=(i+1)/n*6.2832+off-.008,last=r1===262
   const l=(last?28:33)+rnd()*9,h=150+rnd()*40,s=5+rnd()*7
   g.fillStyle='hsl('+h.toFixed(0)+','+s.toFixed(0)+'%,'+l.toFixed(1)+'%)'
   g.beginPath()
   if(n===1)g.arc(0,0,r1-1.6,0,7)
   else{g.arc(0,0,r1-1.6,a0,a1);g.arc(0,0,r0+1.6,a1,a0,true)}
   g.closePath();g.fill()
   g.fillStyle='rgba(225,232,222,.07)';g.beginPath();g.arc(0,0,r1-1.6,a0,a1);g.arc(0,0,r1-4,a1,a0,true);g.closePath();g.fill()
  }
 }
 // moss in the outer joints, wet stains, grit
 for(let i=0;i<700;i++){const a=rnd()*6.2832,r=180+Math.pow(rnd(),.5)*82
  g.fillStyle=i%3?'rgba(84,110,70,.45)':'rgba(110,130,80,.35)';g.beginPath();g.ellipse(Math.cos(a)*r,Math.sin(a)*r,1.5+rnd()*4,1+rnd()*2,a,0,7);g.fill()}
 for(let i=0;i<26;i++){const a=rnd()*6.2832,r=rnd()*250,gr=g.createRadialGradient(Math.cos(a)*r,Math.sin(a)*r,0,Math.cos(a)*r,Math.sin(a)*r,20+rnd()*40)
  gr.addColorStop(0,'rgba(20,28,28,.22)');gr.addColorStop(1,'rgba(20,28,28,0)');g.fillStyle=gr;g.fillRect(-R,-R,2*R,2*R)}
 for(let i=0;i<5000;i++){g.fillStyle=rnd()<.5?'rgba(230,236,228,.06)':'rgba(10,16,16,.12)';g.fillRect((rnd()-.5)*2*R,(rnd()-.5)*2*R,1+rnd()*2,1+rnd()*1.2)}
 const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;t.anisotropy=8
 return t
}
// Ink shell for the merged mooring posts (r3wGeo builds an inkN attribute of smoothed normals).
function r3s3InkMat(){
 const m=new THREE.MeshBasicMaterial({color:new THREE.Color(r3s3Ink),side:THREE.BackSide})
 m.onBeforeCompile=sh=>{sh.vertexShader='attribute vec3 inkN;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed+=inkN*1.1;')}
 m.customProgramCacheKey=()=>'r3s3ink'
 return m
}
const r3s3SheenV=`varying vec3 vW;
void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`
// Ripple rings (one per lucky cell, two cell grids), slow drifting light bands (reflected sky) and the hero's wake.
const r3s3SheenF=`varying vec3 vW;
uniform float uT,uK;uniform vec3 uCol,uCam;uniform vec4 uHero;uniform vec2 uFog;
float r3s3H(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float r3s3N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(r3s3H(i),r3s3H(i+vec2(1,0)),f.x),mix(r3s3H(i+vec2(0,1)),r3s3H(i+vec2(1,1)),f.x),f.y);}
float r3s3R(vec2 p,float cell,float sp,float sd){
 vec2 q=p/cell,id=floor(q),f=q-id;
 float ph=fract(uT*sp+r3s3H(id+sd)*7.3);
 vec2 c=vec2(.3,.3)+.4*vec2(r3s3H(id+sd+1.7),r3s3H(id+sd+3.1));
 float d=length(f-c),R=ph*.27,w=(.008+.016*ph);
 return smoothstep(w,0.,abs(d-R))*(1.-ph)*step(.4,r3s3H(id+sd+5.3));
}
void main(){
 vec2 p=vW.xz;
 float rip=r3s3R(p,260.,.2,0.)+.8*r3s3R(p+vec2(130.,70.),190.,.27,11.);
 float band=smoothstep(.3,.62,r3s3N(p*.004+vec2(uT*.02,uT*.012))*.6+r3s3N(p*.0013-vec2(uT*.008,0.))*.4);
 vec2 hd=p-uHero.xy;float hl=length(hd),wp=fract(uT*1.3),wr=20.+wp*46.;
 float wake=uHero.z*smoothstep(3.5,0.,abs(hl-wr))*(1.-wp);
 float fog=1.-smoothstep(uFog.x,uFog.y,distance(vW,uCam));
 gl_FragColor=vec4(uCol,clamp((rip*.2+band*.06+wake*.3)*fog*uK,0.,.5));
 #include <tonemapping_fragment>
 #include <encodings_fragment>
}`
function r3s3Build(ctx){
 const grp=ctx.group,low=ctx.quality==='low'
 // spawn: round stone ferry platform (top at y .2, under r3world's emblem at .3), eight mooring posts on its rim
 const tex=r3s3PlatformTex(low?512:1024)
 const pm=new THREE.MeshLambertMaterial({map:tex,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 const plat=new THREE.Mesh(new THREE.CircleGeometry(262,72),pm)
 plat.rotation.x=-Math.PI/2;plat.position.y=.2;plat.receiveShadow=true
 grp.add(plat)
 const B=r3wB(true)
 for(let i=0;i<8;i++){
  const a=i/8*6.2832+.39,x=Math.cos(a)*250,z=Math.sin(a)*250
  r3wAdd(B,new THREE.CylinderGeometry(4.6,5.6,20,8),'#4b5551',r3wTRS(x,10,z))
  r3wAdd(B,new THREE.SphereGeometry(5,8,4,0,6.2832,0,Math.PI/2),'#5d6763',r3wTRS(x,20,z))
  r3wAdd(B,new THREE.TorusGeometry(5.8,1.1,4,10),'#8a7650',r3wTRS(x,12,z,Math.PI/2,0,0))
 }
 const bg=r3wGeo(B)
 const posts=new THREE.Mesh(bg,new THREE.MeshToonMaterial({vertexColors:true,gradientMap:r3Ramp()}))
 posts.castShadow=posts.receiveShadow=!!ctx.shadows
 grp.add(posts)
 const ink=new THREE.Mesh(bg,r3s3InkMat());grp.add(ink)
 posts.visible=ink.visible=!(typeof ter!=='undefined'&&ter.on) // terrain on: no solid-looking posts that do not block
 // the water sheen: one transparent plane just above the ground, following the camera (world-space pattern)
 const u={uT:{value:0},uK:{value:low?.75:1},uCol:{value:new THREE.Color('#e9f0ea').convertSRGBToLinear()},uCam:{value:new THREE.Vector3()},
  uHero:{value:new THREE.Vector4()},uFog:{value:new THREE.Vector2(1000,2800)}}
 const sm=new THREE.ShaderMaterial({uniforms:u,vertexShader:r3s3SheenV,fragmentShader:r3s3SheenF,transparent:true,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 const sheen=new THREE.Mesh(new THREE.PlaneGeometry(7000,7000),sm)
 sheen.rotation.x=-Math.PI/2;sheen.position.y=.1;sheen.renderOrder=-.5;sheen.frustumCulled=false
 grp.add(sheen)
 let hk=0
 return {
  update(t,dt){
   u.uT.value=t
   sheen.position.x=Math.round(r3Cam.x/50)*50;sheen.position.z=Math.round(r3Cam.y/50)*50
   if(typeof p!=='undefined'&&p){
    const mv=(p.moving||p.dash>0)?1:0
    if(dt>0)hk+=(mv-hk)*Math.min(1,dt*4)
    u.uHero.value.set(p.x,p.y,hk,0)
   }
   if(r3Camera)u.uCam.value.copy(r3Camera.position)
   if(r3Scene&&r3Scene.fog)u.uFog.value.set(r3Scene.fog.near,r3Scene.fog.far)
  },
  dispose(){tex.dispose()}
 }
}

// ---------- the stage entry (SPEC3D Wave 7 STAGE CONTRACT) ----------
const r3s3Art={
 base:0,
 shift:{h:22,s:.55,l:1.12},
 env:{sky:'#c9cfc8',fog:'#aab6b2',fogK:[1,2.6],hemiSky:'#eef2ea',hemiGround:'#2a3432',hemi:.9,
  sun:'#ffd9b8',sunI:1.15,sunDir:[-.7,.62,-.4],floor:'#46585a',lantern:'#ffb070'},
 sky:{top:'#aebcc0',mid:'#e6e0d4',bot:'#9fb0ac',haze:'#d8dcd2',sunDir:[-.6,.12,-.8],sunCol:'#ffd2a8',sunR:.07,sunOp:.85,hk:1,
  halo:.8,haloPow:9,stars:0,ink:'#55665f',mist:'#eef2ea',mistA:.12,
  mount:[{f:.55,g:.05,n:'#55665f'},{f:.68,g:.07,n:'#6f817a'},{f:.82,g:.09,n:'#8c9d96'},{f:.95,g:.11,n:'#a9b8b0'}],sunN:[-.55,.78,.28]},
 parts:[
  {shape:1,n:70,vel:[-10,-12,6],sway:55,size:[6,10],cols:['#f2efe2','#f4c8d8'],op:.85,box:[1500,520,1300]},
  {shape:0,n:46,vel:[-14,-26,8],sway:50,size:[11,16],cols:['#a89260','#c8b27a'],op:.75,box:[1500,520,1300]}],
 world:{pal:r3s3Pal,patch:{col:'#56724a',str:.38,th:.36,soft:.14,dark:'#2c3a3a'},grade:[.93,.97,1,.78],
  lantern:'#ffb070',core:'#fff0d2',lightI:.75,poolK:.32,gold:'#e2d3a4',disc:'rgba(24,32,30,.4)',glyph:'渡',lamp:'s3lamp',emCol:'#ffe2c0',
  types:['s3lamp','s3reeds','s3lotus','s3walk','s3sampan','s3hut','s3willow','s3perch','s3bridge','s3watch','gate','rocks','grass'],
  defs:r3s3Defs,ground:r3s3Ground,island:r3s3Island},
 build:r3s3Build,
 weather:{amb:[['fogb',2],['lrain',2],['clear',2.5],['petals',.6]],
  ev:{ambush:'storm',stampede:'gale',encircle:'dread',thief:'glitter',shrine:'spirit',moon:'blood',rival:'drizzle'},
  style:{snow:[[3.5,6.5],'#ffffff','#e6eef0'],ash:[[6,12],'#9aa49c','#c0c8c0'],ember:[[6,11],'#ffb070','#ffe0b0'],petal:[[10,16],'#f2efe2','#f4c8d8']}},
 post:{shadow:[.96,1.02,1.03],high:[1.03,1,.97],lift:[.002,.006,.008],gamma:[1,1,1],gain:[1.01,1,.99],sat:.92,contrast:1.07,
  ink:[.42,.52,.52],vig:.38,bloom:.45},
 decals:{dark:'#2e3a36',light:'#dfe8e4',soot:'#26241c',ink:r3s3Ink,glow:'#ffb070',leaves:['#8a9a5a','#a89260','#c8b27a','#6f7a4a'],print:.3,trample:false},
 foes:{rim:'#e8ecd8',rimK:1,tint:'#f2f4f6'},
 cine:{han:'莲潮',seal:'莲',kicker:'The final duel',sub:'Mistress of the Reedmist Ferry'}
}
// Gate: registered only once the stage has been checked in the browser (a half-done stage must never show).
const r3s3Ready=true
if(r3s3Ready&&typeof r3Art!=='undefined'&&r3Art&&r3Art.stages)r3Art.stages[3]=r3s3Art
