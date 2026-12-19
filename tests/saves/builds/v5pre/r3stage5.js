// r3stage5.js — 3D world for stage 5, JADE GATE FRONTIER (关) (wave 7 expansion). Prefix r3s5. Registers r3Art.stages[5]
// per the STAGE CONTRACT (SPEC3D "Wave 7"). Noon over the last frontier: wind-rippled ochre sand with cracked clay pans
// and half-buried road flagstones, rammed-earth walls and beacon towers, tattered war banners, desert poplars and
// tamarisk, bones of old battles, and the turquoise-tiled Jade Gate itself (the landmark, on the spawn's north avenue
// and on about one avenue in twelve). Everything is built from the r3world helpers (r3wAdd / r3wSeg / r3wRoof ...) at
// run start; nothing here allocates per frame.

const r3s5Sand='#9c8058'
// Prop palette (r3wPal shape) — also feeds the reused brazier / rack / rocks / grass defs.
const r3s5Pal={stone:'#8a7a64',stoneD:'#5e4a36',wood:'#5a3a24',lac:'#8a2a22',roof:'#2f9a8c',ridge:'#5fd0c0',verm:'#9a2e22',
 wall:'#c8b090',gold:'#d8b060',bam:['#8a7a44','#7a6a3e','#6a5a34'],bamBase:'#4a3a24',node:'#4a3a24',
 leaf:['#b8a050','#c8a840','#9a8a40','#d8b860'],pine:['#6a7040','#7a7a48','#8a8450'],bark:'#4a3426',
 bloom:['#d8a0a0','#c89090','#e8c0b8'],rock:'#7a5e44',rtop:'#a88a62',grass:['#9a8650','#b09a5c','#7a6a3e'],
 paper:'#c8402c',snow:null,ink:'#1e130b',iron:'#2a2420'}
const r3s5Earth=['#b08a5a','#9a7648','#a8824f','#8e6c42']

// Rammed-earth courses: a stack of slightly inset, colour-banded boxes from x0..x1 (along x), depth d, n courses of
// height ch; `bite(k)` returns [cut0, cut1] — how much each end loses at course k (crumbled ends / breaches).
function r3s5Courses(b,rnd,x0,x1,z,d,n,ch,y0,bite){
 for(let k=0;k<n;k++){
  const [c0,c1]=bite?bite(k):[0,0],a=x0+c0,e=x1-c1
  if(e-a<8)continue
  const dd=d-k*2.2,col=r3s5Earth[(k+(rnd()*2|0))%4]
  r3wAdd(b,new THREE.BoxGeometry(e-a,ch,dd),col,r3wTRS((a+e)/2,y0+k*ch+ch/2,z),{jit:rnd,snow:'#c4a676',snowY:.8})
 }
}

const r3s5Defs={
 // Rammed-earth frontier wall (along x, ~380 long, h 150): tamped courses, a breach, crumbled top, putlog beam ends.
 s5wall:{h:150,sway:0,fade:[70,150],shadow:'big',ink:.8,flat:true,cap:40,build(P,rnd,b){
  const n=6,ch=25,gap=-30+rnd()*40
  r3s5Courses(b,rnd,-190,gap-22,0,46,n,ch,0,k=>[k>3?(k-3)*26+rnd()*10:rnd()*4,k>2?(k-2)*18+rnd()*8:0])
  r3s5Courses(b,rnd,gap+22,190,0,46,n-1,ch,0,k=>[k>1?(k-1)*20+rnd()*8:0,k>3?(k-3)*30+rnd()*10:rnd()*4])
  // crumbled lumps on top and rubble at the foot of the breach
  for(let i=0;i<6;i++){const x=-110+rnd()*220;if(Math.abs(x-gap)<80)continue;r3wAdd(b,r3wBlob(rnd,.5,0),r3s5Earth[i%4],r3wTRS(x,146+rnd()*4,(rnd()-.5)*18,0,rnd()*3,0,[10+rnd()*8,6+rnd()*5,9+rnd()*6]),{jit:rnd})}
  for(let i=0;i<6;i++)r3wAdd(b,r3wBlob(rnd,.5,0),r3s5Earth[(i+1)%4],r3wTRS(gap+(rnd()-.5)*70,4,(rnd()-.5)*70,0,rnd()*3,0,[9+rnd()*9,5+rnd()*4,8+rnd()*8]),{jit:rnd})
  // timber beam ends (putlog holes) in two rows, both faces
  for(const y of [38,88])for(let x=-170;x<=170;x+=42){
   if(Math.abs(x-gap)<40||rnd()<.2)continue
   for(const s of [-1,1])r3wAdd(b,new THREE.BoxGeometry(5,5,4),'#3a2616',r3wTRS(x,y,s*22.5))
  }
  // a reed-mat layer line (frontier walls were laid with reed courses)
  r3wAdd(b,new THREE.BoxGeometry(gap-30+185,2,47),'#6e5a34',r3wTRS((gap-30-185)/2,62.5,0))
  r3wAdd(b,new THREE.BoxGeometry(185-gap-30,2,47),'#6e5a34',r3wTRS((gap+30+185)/2,62.5,0))
  return b
 }},
 // Beacon tower (烽火台): square tapered rammed-earth tower h ~320, timber ladder, crenellated top, beacon fire.
 s5tower:{h:330,sway:0,fade:[90,190],shadow:'big',ink:1.3,flat:true,cap:14,light:[0,312,0],lightK:1.3,glows:[[0,322,0,210,.6]],build(P,rnd,b){
  const n=10,ch=28
  for(let k=0;k<n;k++){
   // one continuous battered frustum; the courses show only as colour bands
   const w0=120-k*4.6,w1=w0-4.6,w=(w0+w1)/2,col=r3s5Earth[(k+(rnd()*2|0))%4]
   r3wAdd(b,new THREE.CylinderGeometry(w1/2/.7071,w0/2/.7071,ch,4),col,r3wTRS(0,k*ch+ch/2,0,0,Math.PI/4,0),{jit:rnd})
   if(k%3===1)for(const s of [-1,1])for(let q=-1;q<=1;q++)r3wAdd(b,new THREE.BoxGeometry(5,5,4),'#3a2616',r3wTRS(q*w*.3,k*ch+ch/2,s*(w/2+1)))
  }
  const top=n*ch,w=120-n*4.6
  // crenellated parapet
  for(let i=0;i<4;i++){
   const a=i*Math.PI/2
   for(let q=-1;q<=1;q++){
    const x=Math.sin(a)*(w/2-4)+Math.cos(a)*q*w*.32,z=Math.cos(a)*(w/2-4)-Math.sin(a)*q*w*.32
    r3wAdd(b,new THREE.BoxGeometry(14,16,14),r3s5Earth[(i+q+4)%4],r3wTRS(x,top+8,z,0,a,0))
   }
  }
  // beacon fire basket on a stone plinth (glow 1: steady, the flicker hack in r3world is tuned for low braziers)
  r3wAdd(b,new THREE.BoxGeometry(28,8,28),P.stoneD,r3wTRS(0,top+4,0))
  r3wAdd(b,new THREE.CylinderGeometry(16,10,12,6),P.iron,r3wTRS(0,top+14,0))
  r3wAdd(b,new THREE.CylinderGeometry(15,15,2,6),'#7a1c0c',r3wTRS(0,top+20,0),{glow:.8})
  r3wAdd(b,new THREE.ConeGeometry(12,26,6),'#e0561e',r3wTRS(0,top+32,0),{glow:1})
  r3wAdd(b,new THREE.ConeGeometry(7,30,5),'#ffb050',r3wTRS(3,top+36,2,0,1,0),{glow:1})
  // ladder of poles up one face and a small pennant
  for(const x of [-12,12])r3wSeg(b,x,0,66,x*.8,top,w/2+3,3.2,P.wood)
  for(let y=24;y<top;y+=26){const f=y/top,z=66+(w/2+3-66)*f;r3wAdd(b,new THREE.BoxGeometry(24*(1-.2*f),2.4,2.4),P.wood,r3wTRS(0,y,z))}
  r3wSeg(b,w/2-6,top,w/2-6,w/2-6,top+70,w/2-6,2.4,P.wood)
  r3wAdd(b,new THREE.BoxGeometry(26,14,1.4),'#8a2a22',r3wTRS(w/2+7,top+60,w/2-6,0,0,-.08))
  // rubble skirt
  for(let i=0;i<5;i++){const a=rnd()*6.28;r3wAdd(b,r3wBlob(rnd,.5,0),r3s5Earth[i%4],r3wTRS(Math.cos(a)*70,4,Math.sin(a)*70,0,rnd()*3,0,[12+rnd()*8,6,10+rnd()*6]),{jit:rnd})}
  return b
 }},
 // Tall war banner (牙旗): pole with a spear finial and a black yak-tail tuft, a long vertical red banner with a
 // black border, gold trim and a tattered hem; a trailing streamer.
 s5banner:{h:250,sway:14,fade:[70,160],shadow:'big',ink:1,cap:48,build(P,rnd,b){
  r3wAdd(b,new THREE.BoxGeometry(16,8,16),P.stoneD,r3wTRS(0,4,0))
  for(let i=0;i<4;i++){const a=i/4*6.28+.4;r3wAdd(b,r3wBlob(rnd,.4,0),P.rock,r3wTRS(Math.cos(a)*13,4,Math.sin(a)*13,0,a,0,[6,5,6]),{jit:rnd})}
  r3wAdd(b,new THREE.CylinderGeometry(2,2.8,240,6),'#3a2418',r3wTRS(0,120,0))
  r3wAdd(b,new THREE.ConeGeometry(3,16,4),'#b8b0a0',r3wTRS(0,248,0))
  r3wAdd(b,new THREE.SphereGeometry(3.6,6,4),P.gold,r3wTRS(0,238,0))
  r3wAdd(b,new THREE.ConeGeometry(6,16,6),'#1a1410',r3wTRS(0,228,0,Math.PI,0,0))
  r3wAdd(b,new THREE.BoxGeometry(62,3.2,3.2),'#3a2418',r3wTRS(29,222,0))
  // banner cloth: black border frame, red field, gold inner trim, roundel
  const bx=30,by=160,bw=52,bh=118
  r3wAdd(b,new THREE.BoxGeometry(bw+8,bh+6,1.4),'#231a16',r3wTRS(bx,by,0,0,0,.02))
  r3wAdd(b,new THREE.BoxGeometry(bw,bh,1.8),'#8a2a22',r3wTRS(bx,by+1,0,0,0,.02))
  for(const x of [-1,1])r3wAdd(b,new THREE.BoxGeometry(2,bh-10,2),P.gold,r3wTRS(bx+x*(bw/2-5),by+1,0,0,0,.02))
  r3wAdd(b,new THREE.BoxGeometry(bw-10,2,2),P.gold,r3wTRS(bx,by+bh/2-5,0,0,0,.02))
  r3wAdd(b,new THREE.CylinderGeometry(15,15,2.2,12),'#231a16',r3wTRS(bx,by+22,0,Math.PI/2,0,0))
  r3wAdd(b,new THREE.TorusGeometry(15,1.4,3,12),P.gold,r3wTRS(bx,by+22,0))
  r3wAdd(b,new THREE.BoxGeometry(14,3,2.4),P.gold,r3wTRS(bx,by+22,0,0,0,.7))
  r3wAdd(b,new THREE.BoxGeometry(14,3,2.4),P.gold,r3wTRS(bx,by+22,0,0,0,-.7))
  // tattered hem: ragged tongues of uneven length
  for(let i=0;i<5;i++){
   const x=bx-bw/2+5+i*(bw-10)/4,L=10+rnd()*16
   r3wAdd(b,new THREE.BoxGeometry(8+rnd()*3,L,1.6),i%2?'#7a241d':'#8a2a22',r3wTRS(x,by-bh/2-L/2+2,0,0,0,(rnd()-.5)*.35))
  }
  r3wAdd(b,new THREE.BoxGeometry(5,70,1.2),'#231a16',r3wTRS(bx+bw/2+6,by+10,0,0,0,-.12))
  return b
 }},
 // Cheval-de-frise: a ground log with crossed sharpened stakes (~160 long, h 60).
 s5cheval:{h:60,sway:0,fade:[60,140],shadow:'big',ink:1.1,cap:60,build(P,rnd,b){
  r3wAdd(b,new THREE.CylinderGeometry(5,5.5,170,6),'#4a3020',r3wTRS(0,14,0,0,0,Math.PI/2))
  for(let x=-70;x<=70;x+=28){
   for(const s of [-1,1]){
    const a=s*.75+(rnd()-.5)*.15,L=78+rnd()*10,M=r3wTRS(x+(rnd()-.5)*4,14,0,a,0,(rnd()-.5)*.1)
    r3wAdd(b,new THREE.CylinderGeometry(2.4,2.8,L,5),i2c(rnd),r3wMul(M,r3wTRS(0,0,0)))
    r3wAdd(b,new THREE.ConeGeometry(2.4,9,5),'#a08060',r3wMul(M,r3wTRS(0,L/2+4.5,0)))
    r3wAdd(b,new THREE.ConeGeometry(2.8,9,5),'#a08060',r3wMul(M,r3wTRS(0,-L/2-4.5,0,Math.PI,0,0)))
   }
   r3wAdd(b,new THREE.TorusGeometry(5.6,1.2,3,8),'#2a1e14',r3wTRS(x,14,0,0,Math.PI/2,0))
  }
  return b
  function i2c(r){return r()<.5?'#5a3a24':'#6a4a2c'}
 }},
 // Broken war cart: tilted plank bed, one standing spoked wheel, one fallen, shafts in the sand, a spilled crate.
 s5cart:{h:70,sway:0,fade:[70,150],shadow:'big',ink:1.1,flat:true,cap:30,build(P,rnd,b){
  const W='#5a3a24',D='#3a2616'
  const bed=r3wTRS(0,26,0,0,0,.22)
  r3wAdd(b,new THREE.BoxGeometry(110,5,62),W,r3wMul(bed,r3wTRS(0,0,0)),{jit:rnd})
  for(const z of [-30,30])r3wAdd(b,new THREE.BoxGeometry(110,16,3),'#6a4a2c',r3wMul(bed,r3wTRS(0,10,z)),{jit:rnd})
  r3wAdd(b,new THREE.BoxGeometry(3,16,58),'#6a4a2c',r3wMul(bed,r3wTRS(-54,10,0)))
  for(let x=-40;x<=40;x+=20)r3wAdd(b,new THREE.BoxGeometry(2,18,2),D,r3wMul(bed,r3wTRS(x,9,31)))
  const wheel=(M)=>{
   r3wAdd(b,new THREE.TorusGeometry(26,3,4,14),D,M)
   r3wAdd(b,new THREE.CylinderGeometry(5,5,10,8),'#2a1e14',r3wMul(M,r3wTRS(0,0,0,Math.PI/2,0,0)))
   for(let i=0;i<6;i++)r3wAdd(b,new THREE.BoxGeometry(2.4,50,2.4),W,r3wMul(M,r3wTRS(0,0,0,0,0,i/6*Math.PI)))
  }
  wheel(r3wTRS(20,26,34,0,0,.2))
  wheel(r3wTRS(-30,3.5,-62,Math.PI/2,0,.4))
  for(const z of [-14,14])r3wSeg(b,56,18,z,128,1,z*1.6,3.4,W)
  r3wAdd(b,new THREE.BoxGeometry(22,18,22),'#7a5a36',r3wTRS(-70,9,22,0,.5,0.1),{jit:rnd})
  r3wAdd(b,new THREE.BoxGeometry(23,2,23),D,r3wTRS(-70,18,22,0,.5,.1))
  return b
 }},
 // Bones of an old battle: a horse skull, a spine with ribs arching out of the sand, a broken spear.
 s5bones:{h:22,sway:0,fade:[0,1],shadow:'small',ink:.8,cap:60,build(P,rnd,b){
  const B='#e4d6b8',D='#b8a888'
  r3wAdd(b,r3wBlob(rnd,.15,1),B,r3wTRS(-46,6,4,0,.3,0,[18,7,8]))
  r3wAdd(b,r3wBlob(rnd,.15,0),B,r3wTRS(-30,7,4,0,.3,0,[9,7,8]))
  for(const z of [-4,4])r3wAdd(b,new THREE.SphereGeometry(2.2,5,3),'#3a2a1a',r3wTRS(-34,10,4+z,0,.3,0))
  for(let i=0;i<9;i++){
   const x=-16+i*7.5
   r3wAdd(b,new THREE.BoxGeometry(6,3,3),D,r3wTRS(x,2,0))
   if(i>0&&i<8){const arc=Math.PI*(.5+rnd()*.5);r3wAdd(b,new THREE.TorusGeometry(14-Math.abs(i-4)*1.4,1.1,3,8,arc),B,r3wTRS(x,-2,0,0,Math.PI/2,rnd()*(Math.PI-arc)))}
  }
  r3wAdd(b,new THREE.CylinderGeometry(1,1.2,70,5),'#4a2c1e',r3wTRS(10,3,22,0,.4,Math.PI/2-.05))
  r3wAdd(b,new THREE.ConeGeometry(2.4,11,4),'#8a8478',r3wTRS(42,4,36,0,.4,-Math.PI/2))
  return b
 }},
 // Tamarisk scrub (红柳): a clump of thin red-brown stems with feathery grey-pink plumes.
 s5tamarisk:{h:95,sway:6,fade:[0,1],shadow:'small',ink:.9,cap:160,build(P,rnd,b){
  const n=7
  for(let i=0;i<n;i++){
   const a=i/n*6.28+rnd()*.6,lean=.25+rnd()*.3,h=60+rnd()*30
   const S=r3wTRS(Math.cos(a)*5,0,Math.sin(a)*5,Math.sin(a)*lean,0,-Math.cos(a)*lean)
   r3wAdd(b,new THREE.CylinderGeometry(1,1.8,h,4),'#6a3a2a',r3wMul(S,r3wTRS(0,h/2,0)))
   r3wAdd(b,r3wBlob(rnd,.4,0),['#b89a8a','#a88a80','#c8a8a0'][i%3],r3wMul(S,r3wTRS(0,h*.8,0,0,rnd()*3,0,[11,22,11])),{jit:rnd,glow:-1})
   if(i%2)r3wAdd(b,new THREE.ConeGeometry(4,14,4),'#d89aa8',r3wMul(S,r3wTRS(0,h+6,0)),{glow:-1})
  }
  r3wAdd(b,r3wBlob(rnd,.4,0),'#9a7a56',r3wTRS(0,2,0,0,0,0,[22,6,20]))
  return b
 }},
 // Desert poplar (胡杨): a thick twisted trunk splitting into gnarled limbs, golden foliage clumps, one dead limb.
 s5poplar:{h:280,sway:4,fade:[100,220],shadow:'big',ink:1.2,cap:40,build(P,rnd,b){
  const bark='#5a4030'
  r3wAdd(b,new THREE.CylinderGeometry(13,19,70,7),bark,r3wTRS(0,35,0,0,0,.06))
  r3wAdd(b,r3wBlob(rnd,.4,0),bark,r3wTRS(0,6,0,0,0,0,[26,10,24]))
  const ends=[]
  const limbs=[[0,.35,90,10],[2.1,.55,80,8],[4.2,.5,85,8.5],[1.1,.9,70,6]]
  for(const [a,tilt,len,r] of limbs){
   const B=r3wMul(r3wTRS(0,66,0,0,a,0),r3wTRS(0,0,0,0,0,-tilt))
   r3wAdd(b,new THREE.CylinderGeometry(r*.6,r,len,6),bark,r3wMul(B,r3wTRS(0,len/2,0)))
   const B2=r3wMul(B,r3wMul(r3wTRS(0,len,0),r3wTRS(0,0,0,.3,0,tilt*.7)))
   r3wAdd(b,new THREE.CylinderGeometry(r*.35,r*.6,len*.8,5),bark,r3wMul(B2,r3wTRS(0,len*.4,0)))
   ends.push(r3wMul(B2,r3wTRS(0,len*.8,0)),r3wMul(B,r3wTRS(0,len,0)))
  }
  // dead grey limb
  const D=r3wMul(r3wTRS(0,60,0,0,5.3,0),r3wTRS(0,0,0,0,0,-1.1))
  r3wAdd(b,new THREE.CylinderGeometry(2,5,90,5),'#8a8278',r3wMul(D,r3wTRS(0,45,0)))
  r3wAdd(b,new THREE.CylinderGeometry(1,2.4,40,4),'#8a8278',r3wMul(D,r3wMul(r3wTRS(0,70,0),r3wTRS(0,20,0,.7,0,0))))
  for(let i=0;i<ends.length;i++){
   const s=(i%2?26:34)+rnd()*10
   r3wAdd(b,r3wBlob(rnd,.4),P.leaf[i%4],r3wMul(ends[i],r3wTRS(0,6,0,0,rnd()*3,0,[s,s*.62,s])),{jit:rnd})
   r3wAdd(b,r3wBlob(rnd,.4,0),P.leaf[(i+1)%4],r3wMul(ends[i],r3wTRS((rnd()-.5)*20,s*.45,(rnd()-.5)*20,0,rnd()*3,0,[s*.6,s*.42,s*.6])),{jit:rnd})
  }
  return b
 }},
 // Cairn of stacked stones with a tattered prayer strip on a stick (h ~70).
 s5cairn:{h:75,sway:0,fade:[50,110],shadow:'big',ink:1.1,flat:true,cap:60,build(P,rnd,b){
  let y=0
  const s=[[24,10],[19,9],[15,8],[11,7],[8,6]]
  for(let i=0;i<s.length;i++){const [r,h]=s[i];r3wAdd(b,r3wBlob(rnd,.35,1),i%2?'#8a7a64':'#a08a6a',r3wTRS((rnd()-.5)*4,y+h*.5,(rnd()-.5)*4,0,rnd()*3,0,[r,h*.62,r*.85]),{jit:rnd});y+=h*1.05}
  r3wSeg(b,2,y-4,0,4,y+26,1,1.6,'#4a2c1e')
  r3wAdd(b,new THREE.BoxGeometry(4,16,.8),'#d8c8a0',r3wTRS(7,y+16,1,0,0,.25))
  r3wAdd(b,new THREE.BoxGeometry(4,12,.8),'#8a2a22',r3wTRS(-1,y+14,1,0,0,-.2))
  return b
 }},
 // Low wind-shaped dune with a sand-lit crest (h ~40 at scale 1; scaleY varies).
 s5dune:{h:40,sway:0,fade:[0,1],shadow:false,ink:0,cap:60,build(P,rnd,b){
  r3wAdd(b,r3wBlob(rnd,.18,2),'#a3845a',r3wTRS(0,-6,0,0,0,0,[130,40,80]),{snow:'#c2a272',snowY:.55})
  r3wAdd(b,r3wBlob(rnd,.2,1),'#a3845a',r3wTRS(70,-4,30,0,.6,0,[60,24,40]),{snow:'#c2a272',snowY:.55})
  return b
 }},
 // THE JADE GATE (玉门): rammed-earth gatehouse 600×180 h 200 with an arched passage and crenellations, and a
 // two-storey gate tower with red columns and turquoise glazed roofs (total h ~420). The landmark.
 s5gate:{h:420,sway:0,fade:[150,280],shadow:'big',ink:1.4,flat:true,cap:6,build(P,rnd,b){
  const V='#9a2e22',T='#2f9a8c',TR='#6fd8c8',PL='#d0bc98'
  // base: two battered rammed-earth blocks flanking the passage, a lintel block above it
  for(const s of [-1,1])for(let k=0;k<5;k++){
   const inset=k*7,col=r3s5Earth[(k+(s>0?1:0))%4]
   r3wAdd(b,new THREE.BoxGeometry(255-inset,40,180-inset*1.2),col,r3wTRS(s*(45+(255-inset)/2),k*40+20,0),{jit:rnd})
  }
  r3wAdd(b,new THREE.BoxGeometry(92,96,170),r3s5Earth[1],r3wTRS(0,152,0),{jit:rnd})
  // the passage: dark tunnel with a round-arched head, stone arch ring, a timber gate leaf ajar
  r3wAdd(b,new THREE.BoxGeometry(88,106,184),'#24180e',r3wTRS(0,53,0))
  r3wAdd(b,new THREE.CylinderGeometry(44,44,184,12,1,false,Math.PI/2,Math.PI),'#24180e',r3wTRS(0,106,0,Math.PI/2,0,0))
  for(const z of [-93,93])r3wAdd(b,new THREE.TorusGeometry(48,5,4,12,Math.PI),'#7a6a58',r3wTRS(0,106,z))
  for(const s of [-1,1])for(const z of [-93,93])r3wAdd(b,new THREE.BoxGeometry(10,106,4),'#7a6a58',r3wTRS(s*48,53,z))
  r3wAdd(b,new THREE.BoxGeometry(40,100,5),'#4a2c1a',r3wTRS(-26,50,70,0,-.7,0))
  for(const y of [20,50,80])r3wAdd(b,new THREE.BoxGeometry(41,3,6),'#2a2420',r3wTRS(-26,y,70,0,-.7,0))
  // name plaque over the arch (gold-rimmed dark board, no text)
  r3wAdd(b,new THREE.BoxGeometry(76,30,4),P.gold,r3wTRS(0,178,91))
  r3wAdd(b,new THREE.BoxGeometry(68,22,5),'#1e2a28',r3wTRS(0,178,91))
  // crenellated parapet all round the top of the base
  for(let x=-288;x<=288;x+=32)for(const z of [-84,84])r3wAdd(b,new THREE.BoxGeometry(18,16,10),r3s5Earth[(x/32|0)&3],r3wTRS(x,208,z))
  for(let z=-60;z<=60;z+=30)for(const x of [-292,292])r3wAdd(b,new THREE.BoxGeometry(10,16,18),r3s5Earth[2],r3wTRS(x,208,z))
  // gate tower: stone podium, lower hall (red columns, plaster walls, lattice), bracket band, turquoise eave
  r3wAdd(b,new THREE.BoxGeometry(310,8,140),'#7a6a58',r3wTRS(0,204,0))
  r3wAdd(b,new THREE.BoxGeometry(250,66,88),PL,r3wTRS(0,241,0))
  for(const x of [-125,-75,-25,25,75,125])for(const z of [-56,56])r3wAdd(b,new THREE.CylinderGeometry(4.6,5.2,72,8),V,r3wTRS(x,244,z))
  for(const z of [-45,45])for(const x of [-100,-50,0,50,100]){
   r3wAdd(b,new THREE.BoxGeometry(30,34,2),'#5a2a1e',r3wTRS(x,240,z))
   for(const q of [-8,0,8])r3wAdd(b,new THREE.BoxGeometry(1.6,34,2.6),'#8a3a26',r3wTRS(x+q,240,z))
  }
  r3wAdd(b,new THREE.BoxGeometry(270,6,124),V,r3wTRS(0,282,0))
  r3wAdd(b,new THREE.BoxGeometry(280,8,132),'#2e6a64',r3wTRS(0,289,0))
  r3wAdd(b,new THREE.BoxGeometry(282,2,134),P.gold,r3wTRS(0,285,0))
  r3wAdd(b,r3wRoof(4,124,40,16,150),T,r3wTRS(0,292,0))
  r3wRidges(b,4,124,40,16,292,TR,2.6,150)
  // upper storey: balcony rail, columns, walls, bracket band, top roof with a long main ridge and chiwen ends
  r3wAdd(b,new THREE.BoxGeometry(200,6,96),'#7a6a58',r3wTRS(0,333,0))
  for(const z of [-46,46])r3wAdd(b,new THREE.BoxGeometry(196,3,3),V,r3wTRS(0,345,z))
  r3wAdd(b,new THREE.BoxGeometry(160,38,60),PL,r3wTRS(0,355,0))
  for(const x of [-80,-27,27,80])for(const z of [-36,36])r3wAdd(b,new THREE.CylinderGeometry(3.6,4,44,8),V,r3wTRS(x,358,z))
  for(const z of [-31,31])for(const x of [-54,0,54]){r3wAdd(b,new THREE.BoxGeometry(34,24,2),'#5a2a1e',r3wTRS(x,356,z));r3wAdd(b,new THREE.BoxGeometry(34,1.6,2.6),'#8a3a26',r3wTRS(x,356,z))}
  r3wAdd(b,new THREE.BoxGeometry(186,7,92),'#2e6a64',r3wTRS(0,382,0))
  r3wAdd(b,r3wRoof(4,92,44,14,96),T,r3wTRS(0,385,0))
  r3wRidges(b,4,92,44,14,385,TR,2.2,96)
  for(const s of [-1,1]){
   r3wAdd(b,new THREE.BoxGeometry(10,16,7),TR,r3wTRS(s*54,432,0,0,0,s*.25))
   r3wAdd(b,new THREE.ConeGeometry(4,12,4),TR,r3wTRS(s*58,442,0,0,0,s*.6))
  }
  // two war banners planted on the front corners of the base
  for(const s of [-1,1]){
   r3wAdd(b,new THREE.CylinderGeometry(1.8,2.2,130,5),'#3a2418',r3wTRS(s*270,265,70))
   r3wAdd(b,new THREE.BoxGeometry(34,62,1.4),'#8a2a22',r3wTRS(s*270+s*18,290,70,0,0,s*.03))
   r3wAdd(b,new THREE.BoxGeometry(38,4,1.6),'#231a16',r3wTRS(s*270+s*18,322,70))
  }
  // rubble and a drift of sand banked against the foot of the wall
  for(let i=0;i<8;i++)r3wAdd(b,r3wBlob(rnd,.5,0),r3s5Earth[i%4],r3wTRS(-280+rnd()*560,3,(rnd()<.5?-1:1)*(92+rnd()*14),0,rnd()*3,0,[10+rnd()*10,5+rnd()*4,8+rnd()*8]),{jit:rnd})
  for(const s of [-1,1])r3wAdd(b,r3wBlob(rnd,.2,1),'#a3845a',r3wTRS(s*190,-4,96,0,0,0,[90,22,26]),{snow:'#c2a272',snowY:.55})
  return b
 }}
}

// ---------- ground: wind-rippled sand, cracked clay pans, half-buried road flagstones, pebbles ----------
function r3s5Ground(g,T,rnd,c){
 const wrap=c.wrap,TAU=Math.PI*2
 g.fillStyle=r3s5Sand;g.fillRect(0,0,T,T)
 // broad tonal drifts (lighter crests / darker hollows)
 for(let i=0;i<46;i++){
  const x=rnd()*T,y=rnd()*T,r=60+rnd()*170,lt=rnd()<.5
  wrap(T,x,y,r,(sx,sy)=>{const gr=g.createRadialGradient(sx,sy,0,sx,sy,r)
   gr.addColorStop(0,lt?'rgba(206,176,126,.32)':'rgba(120,92,56,.22)');gr.addColorStop(1,'rgba(0,0,0,0)')
   g.fillStyle=gr;g.fillRect(sx-r,sy-r,2*r,2*r)})
 }
 // wind ripples: sinuous crests running roughly along y (the wind blows along +x), lee shadow + lit crest,
 // drawn on their own layer and masked into patchy ripple fields
 const px=c.px,rc=document.createElement('canvas');rc.width=rc.height=px
 const rg=rc.getContext('2d');rg.setTransform(px/T,0,0,px/T,0,0);rg.lineCap='round'
 const ph=[rnd()*TAU,rnd()*TAU,rnd()*TAU]
 for(let x0=0;x0<T;x0+=9+rnd()*4){
  const k1=1+(rnd()*2|0),k2=5+(rnd()*3|0),a1=4+rnd()*3,a2=1+rnd()*1.5,p1=ph[0]+x0*.004+rnd()*.4,p2=ph[1]+rnd()*TAU
  for(const [col,off,lw] of [['rgba(104,76,42,.5)',2.2,1.7],['rgba(222,198,148,.55)',0,1.2]]){
   for(const ox of [0,-T,T]){
    rg.strokeStyle=col;rg.lineWidth=lw;rg.beginPath()
    for(let y=0;y<=T;y+=16){
     const x=x0+ox+off+a1*Math.sin(TAU*y/T*k1+p1)+a2*Math.sin(TAU*y/T*k2+p2)
     if(y)rg.lineTo(x,y);else rg.moveTo(x,y)
    }
    rg.stroke()
   }
  }
 }
 const mk=document.createElement('canvas');mk.width=mk.height=px
 const mg=mk.getContext('2d');mg.setTransform(px/T,0,0,px/T,0,0)
 for(let i=0;i<17;i++){
  const x=rnd()*T,y=rnd()*T,r=90+rnd()*160
  wrap(T,x,y,r,(sx,sy)=>{const gr=mg.createRadialGradient(sx,sy,0,sx,sy,r);gr.addColorStop(0,'rgba(0,0,0,.95)');gr.addColorStop(.6,'rgba(0,0,0,.6)');gr.addColorStop(1,'rgba(0,0,0,0)');mg.fillStyle=gr;mg.fillRect(sx-r,sy-r,2*r,2*r)})
 }
 rg.setTransform(1,0,0,1,0,0);rg.globalCompositeOperation='destination-in';rg.drawImage(mk,0,0)
 g.save();g.setTransform(1,0,0,1,0,0);g.globalAlpha=.7;g.drawImage(rc,0,0);g.restore()
 rc.width=rc.height=mk.width=mk.height=1
 // cracked clay pans: flat greyer beds with a mud-crack network (a jittered grid with shared corners, so the
 // plates fit together) and a soft sand rim
 for(let i=0;i<5;i++){
  const x=rnd()*T,y=rnd()*T,R=70+rnd()*70,pts=[],S=17,n=Math.ceil(2*R/S)+1,cj=new Float32Array((n+1)*(n+1)*2),lt=new Float32Array(n*n)
  for(let q=0;q<14;q++){const a=q/14*TAU,rr=R*(.72+rnd()*.38);pts.push(Math.cos(a)*rr,Math.sin(a)*rr*.8)}
  for(let q=0;q<cj.length;q+=2){cj[q]=(rnd()-.5)*S*.7;cj[q+1]=(rnd()-.5)*S*.7}
  for(let q=0;q<lt.length;q++)lt[q]=rnd()
  wrap(T,x,y,R+10,(sx,sy)=>{
   g.save();g.beginPath();for(let q=0;q<28;q+=2){const X=sx+pts[q],Y=sy+pts[q+1];q?g.lineTo(X,Y):g.moveTo(X,Y)}g.closePath()
   g.fillStyle='rgba(150,122,88,.9)';g.fill();g.clip()
   g.lineWidth=1.3;g.strokeStyle='rgba(66,46,26,.75)'
   const ox=sx-R,oy=sy-R,C=(i2,j2,o)=>cj[(j2*(n+1)+i2)*2+o]
   for(let j2=0;j2<n;j2++)for(let i2=0;i2<n;i2++){
    const X=(u,v)=>ox+u*S+C(u,v,0),Y=(u,v)=>oy+v*S+C(u,v,1),l=lt[j2*n+i2]
    g.beginPath();g.moveTo(X(i2,j2),Y(i2,j2));g.lineTo(X(i2+1,j2),Y(i2+1,j2));g.lineTo(X(i2+1,j2+1),Y(i2+1,j2+1));g.lineTo(X(i2,j2+1),Y(i2,j2+1));g.closePath()
    g.fillStyle='rgba('+(146+l*22|0)+','+(118+l*18|0)+','+(84+l*12|0)+',1)';g.fill();g.stroke()
   }
   g.restore()
   g.beginPath();for(let q=0;q<28;q+=2){const X=sx+pts[q],Y=sy+pts[q+1];q?g.lineTo(X,Y):g.moveTo(X,Y)}g.closePath()
   g.strokeStyle='rgba(176,144,98,.75)';g.lineWidth=6;g.stroke()
  })
 }
 // half-buried road flagstones (fragments of the old road between the forts)
 for(let i=0;i<3;i++){
  const x=rnd()*T,y=rnd()*T,a=(rnd()<.5?0:Math.PI/2)+(rnd()-.5)*.5,L=220+rnd()*200,Wd=150
  const st=[];for(let u=-L/2;u<L/2;u+=34+rnd()*14)for(let v=-Wd/2;v<Wd/2;v+=30+rnd()*12){
   const keep=rnd()<.82-Math.pow(Math.abs(u)/(L/2),2)*.6;if(keep)st.push(u,v,26+rnd()*12,24+rnd()*8,30+rnd()*8,rnd())}
  wrap(T,x,y,L/2+20,(sx,sy)=>{
   g.save();g.translate(sx,sy);g.rotate(a)
   g.fillStyle='rgba(92,72,50,.35)';g.fillRect(-L/2,-Wd/2-6,L,Wd+12)
   for(let q=0;q<st.length;q+=6){
    const l=st[q+4]
    g.fillStyle=r3wHsl(30,18,l*1.2,.95);g.fillRect(st[q],st[q+1],st[q+2],st[q+3])
    g.fillStyle='rgba(230,210,170,.25)';g.fillRect(st[q],st[q+1],st[q+2],2)
    g.fillStyle='rgba(40,26,14,.35)';g.fillRect(st[q],st[q+1]+st[q+3]-2.5,st[q+2],2.5)
    if(st[q+5]<.25){g.strokeStyle='rgba(50,34,20,.6)';g.lineWidth=1;g.beginPath();g.moveTo(st[q]+3,st[q+1]+st[q+5]*40);g.lineTo(st[q]+st[q+2]-3,st[q+1]+st[q+3]*.6);g.stroke()}
   }
   // sand drifting over the edges of the road
   for(let q=0;q<16;q++){const u=(rnd()-.5)*L,v=(rnd()<.5?-1:1)*(Wd/2-rnd()*30),r=18+rnd()*34
    const gr=g.createRadialGradient(u,v,0,u,v,r);gr.addColorStop(0,'rgba(156,128,88,.85)');gr.addColorStop(1,'rgba(156,128,88,0)');g.fillStyle=gr;g.fillRect(u-r,v-r,2*r,2*r)}
   g.restore()
  })
 }
 // long wind streaks of pale sand, dark scrub stains
 for(let i=0;i<150;i++){const x=rnd()*T,y=rnd()*T,l=50+rnd()*150,w=2+rnd()*4
  wrap(T,x,y,l,(sx,sy)=>{g.fillStyle='rgba(222,196,146,.16)';g.beginPath();g.ellipse(sx,sy,l,w,(rnd()-.5)*.25,0,7);g.fill()})}
 for(let i=0;i<40;i++){const x=rnd()*T,y=rnd()*T,r=14+rnd()*40
  wrap(T,x,y,r,(sx,sy)=>{g.fillStyle='rgba(100,72,42,.12)';g.beginPath();g.ellipse(sx,sy,r,r*.7,rnd()*3,0,7);g.fill()})}
 // pebbles and grit
 for(let i=0;i<1700;i++){const x=rnd()*T,y=rnd()*T,s=1+rnd()*2.8,dk=rnd()<.55
  wrap(T,x,y,6,(sx,sy)=>{g.fillStyle=dk?'rgba(84,60,36,.7)':'rgba(224,204,160,.6)';g.beginPath();g.ellipse(sx,sy,s,s*.7,rnd()*3,0,7);g.fill()
   if(dk&&s>2.4){g.fillStyle='rgba(236,220,180,.45)';g.fillRect(sx-s*.5,sy-s*.6,s*.8,1)}})}
 for(let i=0;i<14000;i++){g.fillStyle=rnd()<.5?'rgba(236,214,168,.07)':'rgba(70,48,26,.09)';g.fillRect(rnd()*T,rnd()*T,1+rnd()*5,1+rnd()*1.4)}
 return null
}

// ---------- islands (one per 960-unit tile corner; tall things at the back, avenues open) ----------
function r3s5Island(c){
 const {ix,iz,rnd,put,tuft,ti,tj}=c,R=()=>rnd()*6.28,J=k=>(rnd()-.5)*k,lo=c.quality==='low'
 // landmark: the Jade Gate across the avenue — always on the spawn's north avenue, else about one tile in twelve
 const lh=r3wHash(ti,tj,5551)%1000
 const gate=(ti===0&&tj===-1)||(!(ti===0&&tj===0)&&!(ti===0&&tj===-2)&&lh<85)
 if(gate)put('s5gate',ix-480,iz,0,ti===0&&tj===-1?1:.92)
 if(ti===0&&tj===0){
  // the old parade ground at spawn: two war banners flanking the emblem's north side
  put('s5banner',-225,-250,.3,1);put('s5banner',225,-250,2.8,1)
 }
 const roll=rnd()
 if(roll<.25){
  put('s5wall',ix+J(40),iz-30+J(16),Math.PI/2+J(.25),.95+rnd()*.15,.8+rnd()*.35)
  put('s5cheval',ix+80+J(20),iz+130+J(30),.3+J(.4),1)
  if(rnd()<.6)put('s5cheval',ix-70,iz+200+J(30),J(.5),.9)
  if(rnd()<.35)put('s5tower',ix-60+J(30),iz-180,J(.4),.9+rnd()*.1)
  put('rocks',ix+70,iz-170,R(),.6+rnd()*.3);tuft(ix,iz,170,6)
 }else if(roll<.45){
  put('s5banner',ix-60+J(30),iz-150+J(40),R(),1)
  put('s5banner',ix+70+J(30),iz-40+J(40),R(),.92)
  put('rack',ix+10+J(20),iz+110,J(.6),1)
  put('brazier',ix-60,iz+60,R(),.95)
  if(!lo)put('s5cairn',ix+80,iz+190,R(),.8)
  tuft(ix,iz,150,5)
 }else if(roll<.65){
  put('s5poplar',ix-20+J(40),iz-100,R(),.9+rnd()*.25)
  if(rnd()<.5)put('s5poplar',ix+70,iz-200,R(),.7+rnd()*.15)
  put('s5tamarisk',ix+70,iz+20,R(),.9+rnd()*.3)
  put('s5tamarisk',ix-70,iz+120,R(),.8+rnd()*.3)
  if(!lo)put('s5tamarisk',ix+30,iz+170,R(),.7+rnd()*.3)
  put('s5cairn',ix+50,iz+210,R(),.9);tuft(ix,iz,150,10)
 }else if(roll<.8){
  put('s5cart',ix+J(40),iz-60,R(),1)
  if(rnd()<.5)put('s5cart',ix-50,iz-200,R(),.9)
  put('s5bones',ix+60,iz+110,R(),1)
  if(rnd()<.6)put('s5bones',ix-60,iz+40,R(),.8)
  put('rocks',ix-70,iz+180,R(),.7);tuft(ix,iz,140,4)
 }else{
  put('s5dune',ix+J(60),iz-90+J(60),R()*.2-.1,1+rnd()*.4,.7+rnd()*.6)
  put('s5dune',ix+J(80),iz+120+J(60),R()*.2+3,.8+rnd()*.3,.6+rnd()*.5)
  if(rnd()<.6)put('s5tamarisk',ix+90,iz+10,R(),.8+rnd()*.3)
  if(rnd()<.4)put('s5tower',ix-50,iz-180,J(.4),.95)
  put('rocks',ix-80,iz+40,R(),.6);tuft(ix,iz,120,4)
 }
}

// ---------- set piece: the old parade ground at spawn (worn flagstone rings under the 关 emblem) ----------
function r3s5Parade(ctx){
 const R=330,px=ctx.quality==='low'?512:1024,cv=document.createElement('canvas');cv.width=cv.height=px
 const g=cv.getContext('2d'),k=px/(2*R),rnd=ctx.rng(5150),TAU=Math.PI*2
 g.setTransform(k,0,0,k,px/2,px/2)
 // inner square flagstones under the medallion
 for(let y=-170;y<170;y+=34)for(let x=-170;x<170;x+=34){
  if(x*x+y*y>176*176)continue
  g.fillStyle=r3wHsl(32,16,33+rnd()*7);g.fillRect(x+1.5,y+1.5,31,31)
  g.fillStyle='rgba(235,215,175,.18)';g.fillRect(x+1.5,y+1.5,31,2)
 }
 // concentric rings of curved stones
 for(let r0=178;r0<318;r0+=28){
  let a=rnd()*TAU;const end=a+TAU
  while(a<end){
   const da=(36+rnd()*24)/r0,a1=Math.min(end,a+da),fade=r0>250?(318-r0)/68:1
   if(rnd()<.92-(1-fade)*.5){
    g.fillStyle=r3wHsl(30+rnd()*6,14+rnd()*8,32+rnd()*9)
    g.beginPath();g.arc(0,0,r0+25,a+.012,a1-.012);g.arc(0,0,r0+1.5,a1-.012,a+.012,true);g.closePath();g.fill()
    g.strokeStyle='rgba(236,216,176,.2)';g.lineWidth=1.5;g.beginPath();g.arc(0,0,r0+24,a+.02,a1-.02);g.stroke()
   }
   a=a1
  }
 }
 // cracks, grit and sand blown over the outer rings
 for(let i=0;i<60;i++){g.strokeStyle='rgba(40,26,14,.4)';g.lineWidth=1;g.beginPath();let x=(rnd()-.5)*560,y=(rnd()-.5)*560;g.moveTo(x,y);for(let q=0;q<4;q++){x+=(rnd()-.5)*22;y+=(rnd()-.5)*22;g.lineTo(x,y)}g.stroke()}
 for(let i=0;i<70;i++){const a=rnd()*TAU,r=200+rnd()*130,x=Math.cos(a)*r,y=Math.sin(a)*r,s=20+rnd()*50
  const gr=g.createRadialGradient(x,y,0,x,y,s);gr.addColorStop(0,'rgba(156,132,102,.9)');gr.addColorStop(1,'rgba(156,132,102,0)');g.fillStyle=gr;g.fillRect(x-s,y-s,2*s,2*s)}
 for(let i=0;i<2500;i++){g.fillStyle=rnd()<.5?'rgba(236,214,168,.12)':'rgba(60,40,20,.14)';g.fillRect((rnd()-.5)*660,(rnd()-.5)*660,1+rnd()*3,1+rnd())}
 // soft outer edge
 g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='destination-in'
 const gr=g.createRadialGradient(px/2,px/2,px*.42,px/2,px/2,px*.5);gr.addColorStop(0,'rgba(0,0,0,1)');gr.addColorStop(1,'rgba(0,0,0,0)')
 g.fillStyle=gr;g.fillRect(0,0,px,px)
 const tex=new THREE.CanvasTexture(cv);tex.encoding=THREE.sRGBEncoding;tex.anisotropy=8
 const m=new THREE.MeshLambertMaterial({map:tex,color:new THREE.Color(.86,.83,.8),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2*R,2*R),m)
 mesh.rotation.x=-Math.PI/2;mesh.position.set(0,.15,0);mesh.receiveShadow=true;mesh.renderOrder=0
 ctx.group.add(mesh)
 return tex
}

const r3s5Art={
 base:1,shift:null,
 env:{sky:'#9cc4dc',fog:'#d8c098',fogNear:900,fogFar:3400,fogK:[1.5,3.6],hemiSky:'#fff0d0',hemiGround:'#5a3e22',hemi:.75,
  sun:'#fff2d6',sunI:1.3,sunDir:[.3,1,.32],floor:r3s5Sand,lantern:'#ffb050'},
 sky:{top:'#5d94c4',mid:'#b8d2e0',bot:'#e8d4a8',haze:'#f0dcb0',sunDir:[-.3,.62,-.72],sunCol:'#fffaf0',sunR:.05,hk:.72,
  halo:.4,haloPow:16,stars:0,ink:'#6a4a30',mist:'#f0dcb0',mistA:.05,sunN:[-.58,.86,.13],
  mount:[{f:.62,g:.07,n:'#8a6a48'},{f:.74,g:.09,n:'#a8865c'},{f:.86,g:.11,n:'#c4a274'},{f:.97,g:.13,n:'#e0c898'}]},
 parts:[{shape:3,n:240,vel:[90,-4,20],sway:24,size:[4,9],cols:['#d8b880','#f0d8a8'],op:.5,box:[1500,120,1300]},
  {shape:0,n:22,vel:[110,-8,26],sway:60,size:[9,15],cols:['#8a6a48','#b89a8a'],op:.85,box:[1500,160,1300]}],
 world:{
  pal:r3s5Pal,
  patch:{col:'#c4a676',str:.32,th:.6,soft:.14,dark:'#6a4e30'},
  grade:[.82,.8,.79,.6],
  lantern:'#ffb050',core:'#ffe0a0',lightI:.6,poolK:.16,
  gold:'#4a3018',disc:'rgba(90,60,30,.28)',glyph:'关',lamp:'brazier',
  types:['brazier','rocks','grass','rack','s5wall','s5tower','s5banner','s5cheval','s5cart','s5bones','s5tamarisk','s5poplar','s5cairn','s5dune','s5gate'],
  defs:r3s5Defs,
  ground:r3s5Ground,
  island:r3s5Island
 },
 build(ctx){
  const tex=r3s5Parade(ctx)
  return {dispose(){tex.dispose()}}
 },
 weather:{amb:[['clear',3],['ashfall',1.5],['fogb',.5]],
  ev:{ambush:'gale',stampede:'gale',encircle:'dread',thief:'glitter',shrine:'spirit',moon:'blood',rival:'ashfall'},
  style:{snow:[[3.5,6.5],'#fff8e8','#ffffff'],ash:[[5,11],'#c8a070','#e8c890'],ember:[[6,11],'#ffb050','#ffe0a0'],petal:[[11,19],'#d8a0a0','#f0d0c0']}},
 post:{shadow:[1.0,.97,.94],high:[1.05,1.02,.94],lift:[0,-.002,-.008],gamma:[1,1,1],gain:[.95,.93,.91],
  sat:1.0,contrast:1.18,ink:[.40,.30,.22],vig:.45,bloom:.35},
 decals:{dark:'#6a4a2a',light:'#f0e0c0',soot:'#2a1a10',ink:'#2a1a10',glow:'#ffb050',leaves:['#9a7a56','#b89a8a','#8a6a48'],print:.55,trample:false},
 foes:{rim:'#ffd79a',rimK:1,tint:'#e8dcc8'},
 cine:{han:'铁旗',seal:'关',kicker:'The final duel',sub:'Warden of the Jade Gate'}
}
// Gate: registered only once the stage is presentable (flip when ready).
const r3s5Ready=true
if(r3s5Ready&&typeof r3Art!=='undefined'&&r3Art.stages)r3Art.stages[5]=r3s5Art
