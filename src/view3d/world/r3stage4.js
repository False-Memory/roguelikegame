// r3stage4.js — 3D world for stage 4, FROSTBELL MONASTERY (雪) (wave 7 expansion). Prefix r3s4. Registers r3Art.stages[4]
// per the STAGE CONTRACT in SPEC3D "Wave 7": a snow-peak sect monastery in white daylight — blue-grey snow over stone
// terraces, red-lacquer walls and halls, snow-capped pines, stone pagoda-lanterns, prayer banners, a great bell; the
// main hall and a nine-storey pagoda frame the spawn courtyard. The floor is the lightest of any stage, so outlines are
// dark and foes are darkened (foes.tint) to keep the fight readable.
// Registration is gated by r3s4Ready (r3s4Register() can be called by hand to preview).
const r3s4Ready=true

// Prop palette (r3wPal shape). snow = colour of upward faces of anything built with {snow:P.snow}.
const r3s4Pal={stone:'#8a94a4',stoneD:'#5a6474',wood:'#3e2620',lac:'#8e2e26',roof:'#2c3442',ridge:'#c9a55a',verm:'#a8322a',
 wall:'#8e2e26',gold:'#d4a84a',bam:['#5a7a6a','#4a6a5c','#3e5c50'],bamBase:'#22343a',node:'#2e4440',
 leaf:['#2e4048','#3e5660','#566e74','#344a52'],pine:['#263840','#2e4450','#38525c'],bark:'#3a2c2a',
 bloom:['#c8343e','#e0566a','#f4a2b0'],rock:'#5e6878',rtop:'#e8eef6',grass:['#8a8670','#a49c7e','#6e7262'],
 paper:'#c8402c',snow:'#e8eef6',ink:'#161c2a',iron:'#2a2c32'}

// Wraps a built-in prop so the given palette colours turn to snow on upward faces (roof tops, coping, ledges).
function r3s4Snowy(def,keys,ny){
 return Object.assign({},def,{build(P,rnd,b){
  def.build(P,rnd,b)
  const sn=new THREE.Color(P.snow),C=keys.map(k=>new THREE.Color(P[k]))
  for(let i=0;i<b.n;i++){
   if(b.nor[i*3+1]<ny)continue
   const r=b.col[i*3],g=b.col[i*3+1],bl=b.col[i*3+2]
   for(const c of C)if(Math.abs(c.r-r)+Math.abs(c.g-g)+Math.abs(c.b-bl)<.004){b.col[i*3]=sn.r;b.col[i*3+1]=sn.g;b.col[i*3+2]=sn.b;break}
  }
  return b
 }})
}
// Lathe profile of a Chinese temple bell (radius, y), mouth at y 0, crown at y H.
function r3s4BellGeo(R,H){
 const pts=[[0,H],[R*.55,H],[R*.82,H*.97],[R*.95,H*.9],[R,H*.78],[R,H*.16],[R*1.06,H*.05],[R*1.12,0],[R*.96,0]]
 return new THREE.LatheGeometry(pts.map(q=>new THREE.Vector2(q[0],q[1])),12)
}

const r3s4Defs={
 // Snow pine: a straight dark trunk and six drooping needle tiers, each with a snow cap lying on its upper slope.
 fbpine:{h:360,sway:3,fade:[150,330],shadow:'big',ink:1.3,cap:90,build(P,rnd,b){
  r3wAdd(b,new THREE.CylinderGeometry(5.5,9.5,150,7),P.bark,r3wTRS(0,75,0,0,0,.035))
  r3wAdd(b,new THREE.CylinderGeometry(2.5,5.5,210,6),P.bark,r3wTRS(4,250,0,0,0,-.03))
  const tiers=6
  for(let i=0;i<tiers;i++){
   const t=i/(tiers-1),y=100+t*228,r=(80-58*t)*(.9+rnd()*.2),h=50-14*t,rot=rnd()*6.28
   const ox=(rnd()-.5)*10+t*4,oz=(rnd()-.5)*10,sx=.86+rnd()*.28,S=[sx,1,2-sx]
   r3wAdd(b,new THREE.ConeGeometry(r,h,9,1),P.pine[i%3],r3wTRS(ox,y,oz,0,rot,0,S),{jit:rnd})
   // snow: the same cone scaled about its apex (k) and lifted a little, so it covers the top k of the slope
   const k=.5+rnd()*.14
   r3wAdd(b,new THREE.ConeGeometry(r*k*1.04,h*k,9,1),P.snow,r3wTRS(ox,y+h/2-h*k/2+2.2,oz,0,rot,0,S))
   // a few sagging snow clumps on the tier rim
   for(let q=0;q<2;q++){const a=rnd()*6.28,d=r*(.55+rnd()*.25);r3wAdd(b,r3wBlob(rnd,.3,0),P.snow,r3wTRS(ox+Math.cos(a)*d*sx,y-h*.08,oz+Math.sin(a)*d*(2-sx),0,0,0,[9,5,9]))}
  }
  r3wAdd(b,new THREE.ConeGeometry(15,44,7),P.pine[0],r3wTRS(4,352,0))
  r3wAdd(b,new THREE.ConeGeometry(9,22,7),P.snow,r3wTRS(4,364,0))
  return b
 }},
 // Stone pagoda-lantern (stupa): plinth, lotus base, a glowing niche and five snow-laden eaves under a gold finial.
 fbstupa:{h:170,sway:0,fade:[80,180],shadow:'big',ink:1.25,flat:true,cap:40,glows:[[0,58,0,130,.55]],build(P,rnd,b){
  const s=P.stone,d=P.stoneD,sn={snow:P.snow,snowY:.45}
  r3wAdd(b,new THREE.BoxGeometry(50,9,50),d,r3wTRS(0,4.5,0),sn)
  r3wAdd(b,new THREE.CylinderGeometry(17,20,12,8),s,r3wTRS(0,15,0,0,Math.PI/8,0),sn)
  r3wAdd(b,new THREE.CylinderGeometry(9,11,24,8),s,r3wTRS(0,33,0,0,Math.PI/8,0))
  r3wAdd(b,new THREE.CylinderGeometry(16,12,5,8),d,r3wTRS(0,46,0,0,Math.PI/8,0),sn)
  r3wAdd(b,new THREE.BoxGeometry(24,18,24),d,r3wTRS(0,57.5,0))
  r3wAdd(b,new THREE.BoxGeometry(11,12,24.6),P.lantern,r3wTRS(0,57.5,0),{glow:1})
  r3wAdd(b,new THREE.BoxGeometry(24.6,12,11),P.lantern,r3wTRS(0,57.5,0),{glow:1})
  let y=66.5,r=33
  for(let i=0;i<5;i++){
   const rh=9-i*.9
   r3wAdd(b,new THREE.BoxGeometry(r*.72,3,r*.72),d,r3wTRS(0,y+1.5,0))
   r3wAdd(b,r3wRoof(4,r,rh,4.5),d,r3wTRS(0,y+2,0),sn)
   y+=rh+2
   const bh=10-i*1.1
   r3wAdd(b,new THREE.BoxGeometry(r*.5,bh,r*.5),s,r3wTRS(0,y+bh/2,0))
   y+=bh;r*=.83
  }
  for(let i=0;i<4;i++)r3wAdd(b,new THREE.CylinderGeometry(3.6-i*.6,3.6-i*.6,2.2,8),P.gold,r3wTRS(0,y+2+i*4,0))
  r3wAdd(b,new THREE.SphereGeometry(4,8,6),P.gold,r3wTRS(0,y+20,0))
  r3wAdd(b,new THREE.ConeGeometry(2,8,6),P.gold,r3wTRS(0,y+27,0))
  return b
 }},
 // Temple banner pole: a gilded canopy ring on a tall pole, five long hanging banners (red / saffron / maroon).
 fbprayer:{h:280,sway:12,fade:[100,240],shadow:'big',ink:1,cap:40,build(P,rnd,b){
  r3wAdd(b,new THREE.CylinderGeometry(15,17,10,8),P.stoneD,r3wTRS(0,5,0),{snow:P.snow,snowY:.6})
  r3wAdd(b,new THREE.CylinderGeometry(9,12,10,8),P.stone,r3wTRS(0,15,0),{snow:P.snow,snowY:.6})
  r3wAdd(b,new THREE.CylinderGeometry(2.4,3.4,262,6),P.wood,r3wTRS(0,145,0))
  r3wAdd(b,new THREE.CylinderGeometry(30,33,8,10,1),P.lac,r3wTRS(0,252,0))
  r3wAdd(b,new THREE.CylinderGeometry(31,31,2,10,1),P.gold,r3wTRS(0,248,0))
  r3wAdd(b,new THREE.ConeGeometry(36,20,10),P.roof,r3wTRS(0,265,0),{snow:P.snow,snowY:.4})
  r3wAdd(b,new THREE.SphereGeometry(4.5,8,6),P.gold,r3wTRS(0,278,0))
  r3wAdd(b,new THREE.ConeGeometry(2.6,12,6),P.gold,r3wTRS(0,287,0))
  const cols=['#a8322a','#d89a3a','#6a2a3a','#a8322a','#d89a3a']
  for(let i=0;i<5;i++){
   const a=i/5*6.28+.35,L=120+rnd()*40
   const M=r3wTRS(Math.sin(a)*30,248-L/2,Math.cos(a)*30,(rnd()-.5)*.06,a,(rnd()-.5)*.06)
   r3wAdd(b,new THREE.BoxGeometry(15,L,1.3),cols[i],M)
   r3wAdd(b,new THREE.BoxGeometry(16,4,1.8),P.gold,r3wMul(M,r3wTRS(0,L/2-7,0)))
   r3wAdd(b,new THREE.BoxGeometry(16,2.6,1.8),P.gold,r3wMul(M,r3wTRS(0,-L/2+14,0)))
   r3wAdd(b,new THREE.BoxGeometry(9,9,1.9),'#1c1a24',r3wMul(M,r3wTRS(0,L/2-24,0,0,0,.785)))
   // swallow-tail ribbons
   for(const sx of [-1,1])r3wAdd(b,new THREE.BoxGeometry(4,22,1.1),cols[(i+1)%5],r3wMul(M,r3wTRS(sx*4.5,-L/2-9,0,0,0,sx*.12)))
  }
  return b
 }},
 // Bell pavilion: stone platform, four red posts, a snow-loaded hip roof and a bronze temple bell with its striker log.
 fbbell:{h:240,sway:0,fade:[120,260],shadow:'big',ink:1.3,flat:true,cap:14,build(P,rnd,b){
  const V=P.verm,sn={snow:P.snow,snowY:.5},br='#7a5a30'
  r3wAdd(b,new THREE.BoxGeometry(172,14,172),P.stoneD,r3wTRS(0,7,0),sn)
  r3wAdd(b,new THREE.BoxGeometry(156,6,156),P.stone,r3wTRS(0,17,0),sn)
  for(let k=0;k<3;k++)r3wAdd(b,new THREE.BoxGeometry(64,4.7,11),P.stone,r3wTRS(0,2.35+k*4.7,108-k*11),sn)
  for(const [x,z] of [[-58,-58],[58,-58],[-58,58],[58,58]]){
   r3wAdd(b,new THREE.CylinderGeometry(9,10,8,8),P.stone,r3wTRS(x,24,z))
   r3wAdd(b,new THREE.CylinderGeometry(5.5,6.5,140,8),V,r3wTRS(x,98,z))
  }
  for(const s of [-1,1]){
   r3wAdd(b,new THREE.BoxGeometry(128,9,8),V,r3wTRS(0,160,s*58))
   r3wAdd(b,new THREE.BoxGeometry(8,9,128),V,r3wTRS(s*58,160,0))
   r3wAdd(b,new THREE.BoxGeometry(110,14,2),'#1e2a3a',r3wTRS(0,147,s*59.5))
   for(let q=-2;q<=2;q++)r3wAdd(b,new THREE.BoxGeometry(5,5,3),P.gold,r3wTRS(q*24,147,s*60.5))
  }
  r3wAdd(b,new THREE.BoxGeometry(140,8,140),P.wood,r3wTRS(0,169,0))
  r3wAdd(b,r3wRoof(4,122,62,22),P.roof,r3wTRS(0,173,0),{snow:P.snow,snowY:.88})
  r3wRidges(b,4,122,62,22,173,P.ridge,2.6)
  r3wAdd(b,new THREE.SphereGeometry(6.5,8,6),P.gold,r3wTRS(0,240,0))
  r3wAdd(b,new THREE.ConeGeometry(3,13,6),P.gold,r3wTRS(0,250,0))
  // the bell hangs from a cross beam
  r3wAdd(b,new THREE.BoxGeometry(124,8,8),P.wood,r3wTRS(0,152,0))
  r3wAdd(b,new THREE.TorusGeometry(6,2.2,5,8),br,r3wTRS(0,147,0))
  r3wAdd(b,r3s4BellGeo(24,66),br,r3wTRS(0,76,0))
  for(const y of [92,112,134])r3wAdd(b,new THREE.TorusGeometry(24.6,1.6,4,12),'#5a4224',r3wTRS(0,y,0,Math.PI/2,0,0))
  for(let i=0;i<4;i++){const a=i/4*6.28+.785;r3wAdd(b,new THREE.BoxGeometry(2.4,40,3),'#5a4224',r3wTRS(Math.sin(a)*24.4,113,Math.cos(a)*24.4,0,a,0))}
  for(let i=0;i<8;i++){const a=i/8*6.28;r3wAdd(b,new THREE.SphereGeometry(2.2,5,4),'#9a7a44',r3wTRS(Math.sin(a)*25,123,Math.cos(a)*25))}
  // striker log on two ropes
  r3wAdd(b,new THREE.CylinderGeometry(5,5.5,58,7),'#5a3a26',r3wTRS(58,104,0,0,0,Math.PI/2))
  for(const x of [42,74])r3wSeg(b,x,152,0,x,106,0,1.2,'#2a2018')
  return b
 }},
 // Red monastery wall (along x): stone footing, dark skirting, red plaster, two lattice windows, snow-laden tile coping.
 fbwall:{h:120,sway:0,fade:[80,170],shadow:'big',ink:1.15,flat:true,cap:30,build(P,rnd,b){
  const sn={snow:P.snow,snowY:.5}
  r3wAdd(b,new THREE.BoxGeometry(328,14,36),P.stoneD,r3wTRS(0,7,0),sn)
  r3wAdd(b,new THREE.BoxGeometry(318,8,25),'#4e1a16',r3wTRS(0,18,0))
  r3wAdd(b,new THREE.BoxGeometry(316,74,22),P.wall,r3wTRS(0,59,0),{jit:rnd})
  for(const x of [-96,96]){
   r3wAdd(b,new THREE.BoxGeometry(46,34,23),P.stoneD,r3wTRS(x,62,0))
   r3wAdd(b,new THREE.BoxGeometry(38,26,23.6),'#1a1e28',r3wTRS(x,62,0))
   for(const q of [-9,0,9])r3wAdd(b,new THREE.BoxGeometry(2,26,24.2),P.stoneD,r3wTRS(x+q,62,0))
  }
  r3wAdd(b,new THREE.BoxGeometry(46,26,23.4),'#e2d6b8',r3wTRS(0,64,0))
  r3wAdd(b,new THREE.BoxGeometry(40,20,23.8),'#2a1c18',r3wTRS(0,64,0))
  r3wAdd(b,new THREE.BoxGeometry(322,6,28),P.roof,r3wTRS(0,98,0))
  r3wAdd(b,r3wRoof(4,24,13,3,300),P.roof,r3wTRS(0,100,0),sn)
  r3wAdd(b,new THREE.BoxGeometry(304,3.6,3.6),P.stoneD,r3wTRS(0,112.5,0),sn)
  return b
 }},
 // Wind-sculpted snow mounds (drift field).
 fbmound:{h:30,sway:0,fade:[0,1],shadow:'small',ink:0,cap:140,build(P,rnd,b){
  const c='#c9d3e0'
  r3wAdd(b,r3wBlob(rnd,.28),c,r3wTRS(0,0,0,0,0,0,[56,28,38]),{jit:rnd})
  r3wAdd(b,r3wBlob(rnd,.3),c,r3wTRS(42,0,20,0,1,0,[32,19,25]),{jit:rnd})
  r3wAdd(b,r3wBlob(rnd,.3),c,r3wTRS(-36,0,-12,0,2,0,[26,14,21]),{jit:rnd})
  // a dark stone and a few dry stalks poking out of the drift
  r3wAdd(b,r3wBlob(rnd,.4,0),'#4e5868',r3wTRS(18,14,-6,0,rnd()*3,0,[10,8,9]))
  for(let i=0;i<4;i++){const x=-20+rnd()*30,z=8+rnd()*12,h=12+rnd()*10;r3wAdd(b,new THREE.ConeGeometry(1,h,3,1,true),P.grass[i%3],r3wTRS(x,18+h/2,z,(rnd()-.5)*.5,0,(rnd()-.5)*.5))}
  return b
 }},
 // Winter plum (梅): a gnarled black trunk, angular branches, red blossoms, snow on the branches.
 fbplum:{h:200,sway:2,fade:[100,230],shadow:'big',ink:1.1,cap:40,build(P,rnd,b){
  let M=r3wTRS(0,0,0)
  const segs=[[10,7,62,.22],[7,5,52,-.36],[5,3,46,.32]],tips=[]
  const sn={snow:P.snow,snowY:.62}
  for(const [r0,r1,h,tilt] of segs){
   const S=r3wMul(M,r3wTRS(0,0,0,0,0,tilt))
   r3wAdd(b,new THREE.CylinderGeometry(r1,r0,h,6),P.bark,r3wMul(S,r3wTRS(0,h/2,0)),sn)
   M=r3wMul(S,r3wTRS(0,h,0));tips.push(M.clone())
  }
  const ends=[]
  for(let i=0;i<8;i++){
   const base=tips[i%3],a=i*2.4+rnd(),tilt=.6+rnd()*.6,len=30+rnd()*34
   const B=r3wMul(base,r3wMul(r3wTRS(0,-rnd()*22,0,0,a,0),r3wTRS(0,0,0,0,0,-tilt)))
   r3wAdd(b,new THREE.CylinderGeometry(1.3,2.7,len,5),P.bark,r3wMul(B,r3wTRS(0,len/2,0)),sn)
   const E=r3wMul(B,r3wTRS(0,len,0));ends.push(E)
   const B2=r3wMul(E,r3wTRS(0,0,0,0,0,(rnd()-.5)*1.3)),l2=16+rnd()*16
   r3wAdd(b,new THREE.CylinderGeometry(.8,1.3,l2,4),P.bark,r3wMul(B2,r3wTRS(0,l2/2,0)))
   ends.push(r3wMul(B2,r3wTRS(0,l2,0)))
  }
  for(const E of ends)for(let q=0;q<5;q++){
   const s=3+rnd()*3.2
   r3wAdd(b,new THREE.IcosahedronGeometry(1,0),P.bloom[q%3],r3wMul(E,r3wTRS((rnd()-.5)*18,-rnd()*22,(rnd()-.5)*18,rnd()*3,rnd()*3,0,[s,s,s])),{glow:.18})
  }
  return b
 }},
 // MAIN HALL facade (landmark): two-step terrace with balustrade and stairs, eight red columns, lattice doors,
 // a bracket band, double eaves heavy with snow, gold hip ridges, ridge-end ornaments and a gold-framed plaque.
 fbhall:{h:340,sway:0,fade:[260,470],shadow:'big',ink:1.4,flat:true,cap:4,build(P,rnd,b){
  const V=P.verm,sn={snow:P.snow,snowY:.5},W=480,D=150,fz=D/2-8
  r3wAdd(b,new THREE.BoxGeometry(W+90,16,D+100),P.stoneD,r3wTRS(0,8,0),sn)
  r3wAdd(b,new THREE.BoxGeometry(W+56,12,D+66),P.stone,r3wTRS(0,22,0),sn)
  const bz=(D+66)/2-3
  for(let x=-(W+44)/2;x<=(W+44)/2+1;x+=29){if(Math.abs(x)<64)continue;r3wAdd(b,new THREE.BoxGeometry(5,17,5),P.stone,r3wTRS(x,36,bz),sn)}
  for(const s of [-1,1])r3wAdd(b,new THREE.BoxGeometry((W+44)/2-62,4,4),P.stone,r3wTRS(s*((W+44)/4+31),42,bz),sn)
  for(let k=0;k<6;k++)r3wAdd(b,new THREE.BoxGeometry(112,4.7,12),P.stone,r3wTRS(0,2.35+k*4.7,(D+100)/2+62-k*11),sn)
  for(const s of [-1,1])r3wAdd(b,new THREE.BoxGeometry(8,30,70),P.stoneD,r3wTRS(s*60,15,(D+100)/2+34,-.4,0,0),sn)
  // body
  r3wAdd(b,new THREE.BoxGeometry(W-24,132,D-36),P.wall,r3wTRS(0,94,-10))
  const nC=8,step=(W-40)/(nC-1)
  for(let i=0;i<nC;i++){
   const x=-W/2+20+i*step
   r3wAdd(b,new THREE.CylinderGeometry(8,9,8,8),P.stone,r3wTRS(x,32,fz))
   r3wAdd(b,new THREE.CylinderGeometry(6,6.8,132,8),V,r3wTRS(x,94,fz))
   if(i<nC-1){
    const cx=x+step/2,w=step-16
    r3wAdd(b,new THREE.BoxGeometry(w,104,3),'#2a1a18',r3wTRS(cx,86,fz-14))
    for(const y of [52,78,104,128])r3wAdd(b,new THREE.BoxGeometry(w,2,4),P.gold,r3wTRS(cx,y,fz-13))
    for(const q of [-.25,0,.25])r3wAdd(b,new THREE.BoxGeometry(2,74,4),P.gold,r3wTRS(cx+q*w,90,fz-13))
   }
  }
  r3wAdd(b,new THREE.BoxGeometry(W,13,D),V,r3wTRS(0,166,0))
  r3wAdd(b,new THREE.BoxGeometry(W+12,11,D+12),'#24303e',r3wTRS(0,178,0))
  for(let i=0;i<16;i++)r3wAdd(b,new THREE.BoxGeometry(6,6,4),P.gold,r3wTRS(-W/2+12+i*(W-24)/15,178,(D+12)/2+1))
  r3wAdd(b,r3wRoof(4,112,40,16,W-50),P.roof,r3wTRS(0,183,0),{snow:P.snow,snowY:.88})
  r3wRidges(b,4,112,40,16,183,P.ridge,2.6,W-50)
  // upper storey and roof
  r3wAdd(b,new THREE.BoxGeometry(W-150,50,D-56),V,r3wTRS(0,240,0))
  r3wAdd(b,new THREE.BoxGeometry(W-140,8,D-46),'#24303e',r3wTRS(0,268,0))
  r3wAdd(b,new THREE.BoxGeometry(88,36,3),P.gold,r3wTRS(0,240,(D-56)/2+2))
  r3wAdd(b,new THREE.BoxGeometry(78,27,4),'#1a2638',r3wTRS(0,240,(D-56)/2+2.5))
  for(const q of [-22,0,22])r3wAdd(b,new THREE.BoxGeometry(14,14,4.4),P.gold,r3wTRS(q,240,(D-56)/2+2.6))
  r3wAdd(b,r3wRoof(4,98,74,22,W-210),P.roof,r3wTRS(0,271,0),{snow:P.snow,snowY:.88})
  r3wRidges(b,4,98,74,22,271,P.ridge,3.2,W-210)
  const ry=271+74*.93+1.5
  for(const s of [-1,1]){
   const x=s*((W-210)/2+4)
   r3wAdd(b,new THREE.BoxGeometry(10,18,10),P.gold,r3wTRS(x,ry+8,0))
   r3wAdd(b,new THREE.TorusGeometry(8,2.6,5,10,Math.PI*1.25),P.gold,r3wTRS(x-s*2,ry+20,0,0,0,s>0?-.4:Math.PI+.4))
  }
  r3wAdd(b,new THREE.CylinderGeometry(6,7,12,8),P.gold,r3wTRS(0,ry+6,0))
  r3wAdd(b,new THREE.SphereGeometry(6,8,6),P.gold,r3wTRS(0,ry+16,0))
  return b
 }},
 // Nine-storey pagoda (landmark): octagonal red storeys, bracket bands, snow-loaded eaves, a gilded spire.
 fbpagoda:{h:620,sway:0,fade:[220,430],shadow:'big',ink:1.4,flat:true,cap:4,glows:[[0,110,0,140,.35]],build(P,rnd,b){
  const sn={snow:P.snow,snowY:.48},o8=Math.PI/8
  r3wAdd(b,new THREE.CylinderGeometry(96,104,16,8),P.stoneD,r3wTRS(0,8,0,0,o8,0),sn)
  r3wAdd(b,new THREE.CylinderGeometry(84,88,14,8),P.stone,r3wTRS(0,23,0,0,o8,0),sn)
  for(let k=0;k<4;k++)r3wAdd(b,new THREE.BoxGeometry(60,4.6,11),P.stone,r3wTRS(0,2.3+k*4.6,104+36-k*10),sn)
  let y=30,r=60
  for(let i=0;i<9;i++){
   const bh=i===0?72:44-i*2.4
   r3wAdd(b,new THREE.CylinderGeometry(r*.93,r,bh,8),P.verm,r3wTRS(0,y+bh/2,0,0,o8,0))
   // dark doorway / window on the four main faces
   for(let q=0;q<4;q++){const a=q*Math.PI/2,dd=r*.9;r3wAdd(b,new THREE.BoxGeometry(r*.36,bh*.56,4),i===1?P.lantern:'#1e1a22',r3wTRS(Math.sin(a)*dd,y+bh*.45,Math.cos(a)*dd,0,a,0),i===1?{glow:.6}:undefined)}
   r3wAdd(b,new THREE.CylinderGeometry(r*1.06,r*.98,7,8),'#24303e',r3wTRS(0,y+bh+3,0,0,o8,0))
   const rr=r*1.62,rh=20-i*.9
   r3wAdd(b,r3wRoof(8,rr,rh,9-i*.4),P.roof,r3wTRS(0,y+bh+6,0),{snow:P.snow,snowY:.86})
   y+=bh+6+rh*.55;r*=.885
  }
  for(let i=0;i<7;i++)r3wAdd(b,new THREE.CylinderGeometry(7-i*.6,7-i*.6,3,10),P.gold,r3wTRS(0,y+4+i*7,0))
  r3wAdd(b,new THREE.CylinderGeometry(1.6,2.6,70,6),P.gold,r3wTRS(0,y+35,0))
  r3wAdd(b,new THREE.SphereGeometry(7,8,6),P.gold,r3wTRS(0,y+62,0))
  r3wAdd(b,new THREE.ConeGeometry(3,16,6),P.gold,r3wTRS(0,y+76,0))
  return b
 }},
 // Built-ins with snow on their roofs: the stone lantern (this stage's lamp), the paifang gate and the stele.
 fblantern:null,gate:null,stele:null
}
r3s4Defs.fblantern=r3s4Snowy(r3wDefs.slantern,['roof'],.62)
r3s4Defs.gate=r3s4Snowy(r3wDefs.gate,['roof','wood'],.5)
r3s4Defs.stele=r3s4Snowy(r3wDefs.stele,['roof'],.5)

// Ground tile (1024 units, seamless): blue-grey snow over stone terraces — swept flagstone squares with dark joints
// half-buried at their edges, lit drifts with blue lee shadows, wind ripples, ice patches, gravel and frost sparkle.
function r3s4Ground(g,T,rnd,o){
 const wrap=o.wrap,hsl=o.hsl
 g.fillStyle='#8d9bab';g.fillRect(0,0,T,T)
 const blob=(x,y,rx,ry,a,col0,col1)=>wrap(T,x,y,Math.max(rx,ry)+4,(sx,sy)=>{
  g.save();g.translate(sx,sy);g.rotate(a);g.scale(1,ry/rx)
  const gr=g.createRadialGradient(0,0,0,0,0,rx);gr.addColorStop(0,col0);gr.addColorStop(1,col1)
  g.fillStyle=gr;g.beginPath();g.arc(0,0,rx,0,7);g.fill();g.restore()})
 // broad tonal variation
 for(let i=0;i<60;i++){const lt=rnd()<.55,r=70+rnd()*150
  blob(rnd()*T,rnd()*T,r,r*(.5+rnd()*.4),rnd()*3,lt?'rgba(206,216,230,.34)':'rgba(92,106,128,.2)',lt?'rgba(206,216,230,0)':'rgba(92,106,128,0)')}
 // swept flagstone terraces: a few 256-unit squares (4x4 per tile, so they tile seamlessly), swept clear near their
 // middle and ragged toward the edges where the snow lies; a dark joint under every stone
 const S=256,flag=[]
 for(let j=0;j<4;j++)for(let i=0;i<4;i++){
  if(rnd()>.3)continue
  const x0=i*S,y0=j*S,cx=x0+S/2,cy=y0+S/2,rag=.45+rnd()*.2;flag.push([x0,y0,rag])
  const rowH=40
  for(let y=y0+4;y<y0+S-6;y+=rowH){
   let x=x0+4-rnd()*40
   while(x<x0+S-4){
    const w=44+rnd()*44,xa=Math.max(x,x0+4),xb=Math.min(x+w,x0+S-4),h=Math.min(rowH,y0+S-6-y)
    const d=Math.max(Math.abs((xa+xb)/2-cx),Math.abs(y+h/2-cy))/(S/2)
    if(xb-xa>6&&!(d>rag&&rnd()<(d-rag)*2.6)){
     g.fillStyle='rgba(58,66,82,.85)';g.fillRect(xa-1,y-1,xb-xa+2,h+2)
     const l=40+rnd()*9,hue=212+rnd()*12,sat=7+rnd()*8
     g.fillStyle=hsl(hue,sat,l);g.fillRect(xa+1.5,y+1.5,xb-xa-3,h-3)
     g.fillStyle='rgba(236,242,250,.16)';g.fillRect(xa+1.5,y+1.5,xb-xa-3,2)
     g.fillStyle='rgba(20,26,40,.22)';g.fillRect(xa+1.5,y+h-5,xb-xa-3,2.5)
     if(rnd()<.3){g.fillStyle='rgba(206,216,230,.4)';g.fillRect(xa+2,y+h-7,xb-xa-4,3)} // snow in the joint
     if(rnd()<.14){g.strokeStyle='rgba(20,26,40,.4)';g.lineWidth=1;g.beginPath();let qx=xa+4+rnd()*(xb-xa-8),qy=y+3;g.moveTo(qx,qy);for(let q=0;q<3;q++){qx+=(rnd()-.5)*12;qy+=(h-6)/3;g.lineTo(qx,qy)}g.stroke()}
    }
    x+=w
   }
  }
 }
 // snow drifting back over the terraces' ragged rims (soft, uneven)
 for(const [x0,y0,rag] of flag){
  for(let k=0;k<30;k++){
   const a=rnd()*6.283,e=rag+.1+rnd()*.45,c=Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)))
   const x=x0+S/2+Math.cos(a)/c*e*S/2,y=y0+S/2+Math.sin(a)/c*e*S/2,r=16+rnd()*30
   blob(x,y,r,r*(.55+rnd()*.4),rnd()*3,'rgba(176,190,208,.5)','rgba(176,190,208,0)')
  }
  for(let k=0;k<4;k++)blob(x0+40+rnd()*(S-80),y0+40+rnd()*(S-80),12+rnd()*22,6+rnd()*10,rnd()*3,'rgba(186,198,216,.4)','rgba(186,198,216,0)')
 }
 // wind drifts: long lit streaks with a blue lee shadow on the far side (wind from the west-north-west)
 const wa=-.32
 for(let i=0;i<110;i++){
  const x=rnd()*T,y=rnd()*T,L=26+rnd()*60,w=5+rnd()*9
  blob(x+Math.sin(wa)*w*.8,y+Math.cos(wa)*w*.8,L,w*.7,wa,'rgba(92,106,132,.18)','rgba(92,106,132,0)')
  blob(x,y,L,w,wa,'rgba(214,224,238,.32)','rgba(220,228,240,0)')
 }
 // wind ripples (sastrugi): short curved strokes, a light crest over a faint shadow
 g.lineCap='round'
 for(let i=0;i<220;i++){
  const x=rnd()*T,y=rnd()*T,L=10+rnd()*26,a=wa+(rnd()-.5)*.4,bend=(rnd()-.5)*8
  wrap(T,x,y,40,(sx,sy)=>{
   const dx=Math.cos(a)*L,dy=Math.sin(a)*L
   g.strokeStyle='rgba(84,98,122,.14)';g.lineWidth=2.2;g.beginPath();g.moveTo(sx-dx,sy-dy+1.6);g.quadraticCurveTo(sx+bend,sy+bend+1.6,sx+dx,sy+dy+1.6);g.stroke()
   g.strokeStyle='rgba(236,242,250,.22)';g.lineWidth=1.6;g.beginPath();g.moveTo(sx-dx,sy-dy);g.quadraticCurveTo(sx+bend,sy+bend,sx+dx,sy+dy);g.stroke()
  })
 }
 // frozen puddles: flat, irregular, low-contrast (they must never read as pickups)
 for(let i=0;i<4;i++){
  const x=rnd()*T,y=rnd()*T,rx=34+rnd()*40,ry=rx*(.35+rnd()*.25),a=rnd()*3,ox=(rnd()-.5)*rx*.8,oy=(rnd()-.5)*ry
  wrap(T,x,y,rx+40,(sx,sy)=>{
   g.save();g.translate(sx,sy);g.rotate(a)
   g.fillStyle='rgba(122,146,172,.3)';g.beginPath();g.ellipse(0,0,rx,ry,0,0,7);g.fill();g.beginPath();g.ellipse(ox,oy+ry*.4,rx*.6,ry*.8,.4,0,7);g.fill()
   g.strokeStyle='rgba(236,244,252,.3)';g.lineWidth=1.2;g.beginPath();g.moveTo(-rx*.6,-ry*.2);g.lineTo(-rx*.1,-ry*.45);g.stroke()
   g.strokeStyle='rgba(60,80,110,.25)';g.lineWidth=1;g.beginPath();g.moveTo(-rx*.5,ry*.1);g.lineTo(rx*.1,-ry*.2);g.lineTo(rx*.5,ry*.25);g.stroke()
   g.restore()
  })
 }
 // gravel and stones poking through, in loose clusters; dry grass flecks
 for(let c=0;c<26;c++){
  const cx=rnd()*T,cy=rnd()*T
  for(let i=0;i<12;i++){
   const x=cx+(rnd()-.5)*70,y=cy+(rnd()-.5)*50
   wrap(T,x,y,10,(sx,sy)=>{g.fillStyle=rnd()<.5?'rgba(70,78,92,.7)':'rgba(96,104,118,.6)';g.beginPath();g.ellipse(sx,sy,1.5+rnd()*3.5,1+rnd()*2.4,rnd()*3,0,7);g.fill()
    g.fillStyle='rgba(236,242,250,.6)';g.fillRect(sx-1.5,sy-2.2,3,1.2)})
  }
  for(let i=0;i<6;i++){const x=cx+(rnd()-.5)*90,y=cy+(rnd()-.5)*60
   wrap(T,x,y,12,(sx,sy)=>{g.strokeStyle='rgba(140,128,96,.55)';g.lineWidth=1;g.beginPath();g.moveTo(sx,sy);g.lineTo(sx+(rnd()-.5)*6,sy-5-rnd()*5);g.stroke()})}
 }
 // frost sparkle and fine grain
 for(let i=0;i<9000;i++){
  const v=rnd()
  g.fillStyle=v<.35?'rgba(246,250,255,.35)':v<.7?'rgba(70,84,108,.07)':'rgba(214,224,238,.08)'
  g.fillRect(rnd()*T,rnd()*T,v<.35?1.2:1+rnd()*5,1+rnd()*1.2)
 }
 return null
}

// One garden island per 960-unit tile (around its +x/+z corner). Landmarks: the main hall and the nine-storey pagoda
// frame the spawn (north-west and north-east of it), and about one tile in nine elsewhere holds a hall, pagoda or
// great bell.
function r3s4Island(c){
 const ix=c.ix,iz=c.iz,rnd=c.rnd,put=c.put,tuft=c.tuft,R=()=>rnd()*6.28,J=k=>(rnd()-.5)*k
 const pines=(n,x,z,sp)=>{for(let i=0;i<n;i++)put('fbpine',x+J(sp),z+J(sp*1.4),R(),.85+rnd()*.3,.85+rnd()*.3,.85+rnd()*.25)}
 const mounds=(n,x,z,sp)=>{for(let i=0;i<n;i++)put('fbmound',x+J(sp),z+J(sp),J(.8),.6+rnd()*.7,.7+rnd()*.8)}
 let lm=-1
 if(c.ti===-1&&c.tj===-1)lm=0
 else if(c.ti===0&&c.tj===-1)lm=1
 else if(!(c.ti===0&&c.tj===0)&&r3wHash(c.ti,c.tj,4441)%9===0)lm=r3wHash(c.ti,c.tj,977)%3
 if(lm===0){
  put('fbhall',ix,iz-70,0,1);pines(2,ix-230,iz-210,40);put('fbpine',ix+240,iz-190,R(),1.05)
  put('fbstupa',ix-150,iz+150,0,.9);put('fbstupa',ix+150,iz+150,0,.9);mounds(3,ix,iz+230,160);tuft(ix,iz+190,200,6)
  return
 }
 if(lm===1){
  put('fbpagoda',ix+30,iz-90,(rnd()*8|0)*Math.PI/4,1);pines(2,ix-120,iz-150,60);put('fbplum',ix+130,iz+110,R(),1)
  put('incense',ix+30,iz+170,R(),1);mounds(2,ix-110,iz+150,80);tuft(ix,iz+120,180,6)
  return
 }
 if(lm===2){
  put('fbbell',ix,iz-40,0,1.3);pines(2,ix-160,iz-230,50);put('fbprayer',ix+150,iz+130,R(),1);put('fbprayer',ix-150,iz+130,R(),1)
  mounds(2,ix,iz+220,120);tuft(ix,iz+160,180,6)
  return
 }
 const roll=rnd()
 if(roll<.3){ // snow pines and icy rocks
  put('fbpine',ix-40+J(40),iz-120,R(),.95+rnd()*.2);put('fbpine',ix+60+J(30),iz+10,R(),.8+rnd()*.2)
  if(rnd()<.5)put('fbpine',ix-70,iz+110,R(),.7+rnd()*.15)
  put('boulder',ix+70,iz+150,R(),.8+rnd()*.3);put('rocks',ix-60,iz+200,R(),.7+rnd()*.3);mounds(2,ix,iz+60,200);tuft(ix,iz,160,8)
 }else if(roll<.5){ // stupa, censer, lantern and a plum
  put('fbstupa',ix+J(30),iz-60,J(.3),1);put('incense',ix+10,iz+70,R(),1);put('fblantern',ix-80,iz+140,J(.3),.9)
  put('fbplum',ix+80+J(30),iz-170,R(),.9+rnd()*.25);mounds(2,ix-60,iz-150,80);tuft(ix,iz,150,8)
 }else if(roll<.65){ // banner poles and a stele
  put('fbprayer',ix-60,iz-140,R(),1);put('fbprayer',ix+60,iz-40,R(),.9+rnd()*.15);if(rnd()<.6)put('fbprayer',ix-30,iz+80,R(),.85)
  put('stele',ix+40,iz+170,J(.4),.9);mounds(2,ix,iz+20,180);tuft(ix,iz,150,8)
 }else if(roll<.8){ // red wall with a bell pavilion
  put('fbwall',ix-80,iz-40,Math.PI/2,1);put('fbbell',ix+50,iz-30,J(.2),.8+rnd()*.1)
  put('fbplum',ix+70,iz+180,R(),.85);put('fbpine',ix-60,iz+200,R(),.75);tuft(ix,iz,150,6)
 }else{ // drift field
  mounds(4+(rnd()*3|0),ix,iz,240);put('rocks',ix+J(120),iz+J(240),R(),.7+rnd()*.3);put('boulder',ix+J(120),iz+J(240),R(),.6+rnd()*.3)
  if(rnd()<.5)put('fbplum',ix+J(80),iz-160,R(),.9);tuft(ix,iz,180,6)
 }
}

// Set piece: the swept spawn courtyard — concentric rings of dark flagstones (r 280) under the 雪 emblem, its rim
// fading into the snow. One transparent ground disc.
function r3s4Build(ctx){
 const px=ctx.quality==='low'?512:1024,R=300,cv=document.createElement('canvas');cv.width=cv.height=px
 const g=cv.getContext('2d'),rnd=ctx.rng(4404),k=px/(2*R)
 g.setTransform(k,0,0,k,px/2,px/2)
 g.fillStyle='#2a303c';g.beginPath();g.arc(0,0,286,0,7);g.fill()
 for(let r0=0;r0<280;r0+=34){
  const r1=Math.min(r0+34,284),n=r0<1?1:Math.max(6,Math.round(2*Math.PI*(r0+17)/62)),off=rnd()*6.28,gap=2/Math.max(r1,1)
  for(let s=0;s<n;s++){
   const a0=off+s/n*6.283+gap,a1=off+(s+1)/n*6.283-gap
   g.fillStyle='hsl('+(212+rnd()*12)+','+(7+rnd()*7)+'%,'+(27+rnd()*8)+'%)'
   g.beginPath()
   if(n===1)g.arc(0,0,r1-2,0,7)
   else{g.arc(0,0,r1-2,a0,a1,false);g.arc(0,0,r0+2,a1,a0,true);g.closePath()}
   g.fill()
   if(n>1&&rnd()<.4){const t0=a0+(a1-a0)*rnd()*.5;g.strokeStyle='rgba(196,208,224,.3)';g.lineWidth=1.6+rnd()*1.6;g.beginPath();g.arc(0,0,r1-3.5,t0,t0+(a1-t0)*(.3+rnd()*.6));g.stroke()}
   if(n>1&&rnd()<.25){const am=a0+(a1-a0)*rnd(),rm=r0+4+(r1-r0-8)*rnd();g.fillStyle='rgba(16,20,30,.3)';g.fillRect(Math.cos(am)*rm-2,Math.sin(am)*rm-1,3+rnd()*4,1.4)}
  }
 }
 // snow swept into drifts toward the rim
 for(let i=0;i<46;i++){
  const a=rnd()*6.283,r=244+rnd()*46,rr=10+rnd()*22,x=Math.cos(a)*r,y=Math.sin(a)*r
  const gr=g.createRadialGradient(x,y,0,x,y,rr);gr.addColorStop(0,'rgba(132,146,166,.6)');gr.addColorStop(1,'rgba(132,146,166,0)')
  g.fillStyle=gr;g.fillRect(x-rr,y-rr,2*rr,2*rr)
 }
 // soft alpha edge
 g.globalCompositeOperation='destination-in'
 const m=g.createRadialGradient(0,0,250,0,0,298);m.addColorStop(0,'rgba(0,0,0,1)');m.addColorStop(1,'rgba(0,0,0,0)')
 g.fillStyle=m;g.fillRect(-R,-R,2*R,2*R)
 const tex=new THREE.CanvasTexture(cv);tex.encoding=THREE.sRGBEncoding;tex.anisotropy=4
 const mat=new THREE.MeshLambertMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 const disc=new THREE.Mesh(new THREE.PlaneGeometry(2*R,2*R),mat)
 disc.rotation.x=-Math.PI/2;disc.position.set(0,.15,0);disc.receiveShadow=true;disc.renderOrder=-.5
 ctx.group.add(disc)
 return {dispose(){tex.dispose()}}
}

function r3s4Register(){
 if(typeof r3Art==='undefined'||!r3Art||!r3Art.stages)return
 r3Art.stages[4]={
  base:2,
  env:{sky:'#dfe6ee',fog:'#c8d2de',fogNear:700,fogFar:2900,fogK:[1.2,2.8],hemiSky:'#f4f8ff',hemiGround:'#4a5468',hemi:.9,
   sun:'#f4f6ff',sunI:1.15,sunDir:[.3,.9,.45],floor:'#8d9bab',lantern:'#ffcf8a'},
  sky:{top:'#9fb4cc',mid:'#e4ecf4',bot:'#c4d0dc',haze:'#eef3f8',sunDir:[.25,.5,-.83],sunCol:'#ffffff',sunR:.045,sunOp:.8,
   hk:1,halo:.45,haloPow:9,stars:0,ink:'#3a4a60',mist:'#dfe6f0',mistA:.05,
   mount:[{f:.62,g:.13,n:'#5a6a80'},{f:.74,g:.17,n:'#7a8aa0'},{f:.86,g:.21,n:'#9aaac0'},{f:.97,g:.25,n:'#b8c6d6'}],sunN:[-.55,.8,.13]},
  parts:[
   {shape:3,n:320,vel:[60,-30,10],sway:22,size:[3,7],cols:['#ffffff','#e8f0ff'],op:.9,box:[1500,520,1300]},
   {shape:3,n:50,vel:[150,-3,28],sway:12,size:[28,52],cols:['#f4f8ff','#dde6f2'],op:.14,box:[1600,50,1300]},
   {shape:1,n:16,vel:[48,-22,8],sway:50,size:[9,13],cols:['#c8343e','#f08a9a'],op:.9,box:[1500,520,1300]}
  ],
  world:{pal:r3s4Pal,
   patch:{col:'#b8c4d4',str:.38,th:.4,soft:.24,dark:'#5e6a7c'},
   grade:[.68,.72,.8,.9],
   lantern:'#ffcf8a',core:'#fff4d8',lightI:.7,poolK:.22,gold:'#e6cc8a',disc:'rgba(34,42,58,.6)',glyph:'雪',lamp:'fblantern',
   types:['fblantern','rocks','boulder','grass','stele','incense','gate','fbpine','fbstupa','fbprayer','fbbell','fbwall','fbmound','fbplum','fbhall','fbpagoda'],
   defs:r3s4Defs,ground:r3s4Ground,island:r3s4Island},
  build:r3s4Build,
  weather:{amb:[['lsnow',3],['snowfall',1.5],['fogb',1],['clear',1]],
   ev:{ambush:'blizzard',stampede:'blizzard',encircle:'dread',thief:'glitter',shrine:'spirit',moon:'blood',rival:'snowfall'},
   style:{snow:[[3.5,6.5],'#ffffff','#e8f0ff'],ash:[[6,12],'#c8d0dc','#e8eef6'],ember:[[6,11],'#ffcf8a','#fff0d0'],petal:[[11,19],'#ff9ab0','#ffe0e8']}},
  post:{shadow:[.94,.98,1.06],high:[1.02,1.01,1.0],lift:[-.004,0,.01],gamma:[1,1,.99],gain:[1,1,1.01],sat:.9,contrast:1.1,ink:[.30,.34,.44],vig:.3,bloom:.5},
  decals:{dark:'#5e6a7c',light:'#eef4ff',soot:'#2a303c',ink:'#161c2a',glow:'#a8c8ff',leaves:['#c8343e','#e0566a'],print:.8,trample:false},
  foes:{rim:'#d6ecff',rimK:1,tint:'#c2c6d2'},
  cine:{han:'霜钟',seal:'钟',kicker:'The final duel',sub:'Abbot of the Frostbell Monastery'}
 }
}
if(r3s4Ready)r3s4Register()
