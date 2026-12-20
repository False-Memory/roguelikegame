// `c` is a let so the 3D renderer (r3core.js) can point the 2D drawing code at its paint planes for a moment.
const canvas=document.querySelector('canvas:not(#gl)')
let c=canvas.getContext('2d')
let W,H,scale
function resize(){
 // The world shown is never more than the fight's fixed view of 1280 x 720 units (runViewW/H in game.js), so foes
 // that enter at its edge enter at the edge of every screen, and a bigger window shows the same fight, larger.
 scale=Math.max(.62,canvas.clientWidth/1280,canvas.clientHeight/720)
 W=canvas.clientWidth/scale;H=canvas.clientHeight/scale
 canvas.width=canvas.clientWidth*devicePixelRatio;canvas.height=canvas.clientHeight*devicePixelRatio
 c.setTransform(scale*devicePixelRatio,0,0,scale*devicePixelRatio,0,0)
}
new ResizeObserver(resize).observe(canvas)
resize()
const tile=document.createElement('canvas')
tile.width=tile.height=960
// Both renderers can start with their procedural floor while the selected painting loads.
const groundNames=['bamboo','ember','moon','reedmist','frostbell','jade-gate']
let courtStage=0,courtPainting=null
function loadCourtPainting(trial){
 if(courtPainting&&courtStage===trial)return
 courtStage=trial
 const img=courtPainting=new Image()
 img.onload=()=>{if(img===courtPainting)makeCourt(trial)}
 img.src='assets/grounds/'+groundNames[trial]+'.webp'
}
// Opened from a folder (file://), the browser counts a picture as coming from another site: a canvas it is drawn on
// still shows in 2D but can no longer be handed to WebGL. The 3D view asks this first and keeps its own floor if not.
function courtPaintingUsable(){
 try{const c=document.createElement('canvas');c.width=c.height=1;const g=c.getContext('2d');g.drawImage(courtPainting,0,0,1,1);g.getImageData(0,0,1,1);return true}
 catch{return false}
}
function paintGround(g,trial,size){
 if(trial!==courtStage||!courtPainting?.naturalWidth)return
 g.save()
 g.setTransform(1,0,0,1,0,0)
 g.drawImage(courtPainting,0,0,size,size)
 // Subdue the lighter pigments so attacks and pickups stand out.
 g.fillStyle=['#07343655','#250e1422','#11153630','#102e4266','#24375525','#4a261645'][trial]
 g.fillRect(0,0,size,size)
 g.restore()
}
function makeCourt(trial=0){
 trial=trial>=0&&trial<landLook.length?trial|0:0
 loadCourtPainting(trial)
 if(trial>2)return landCourt(trial)
 const g=tile.getContext('2d')
 let seed=28
 const r=()=> (seed=seed*16807%2147483647)/2147483647
 g.setTransform(1,0,0,1,0,0);g.fillStyle=['#223c3e','#422d2b','#282842'][trial];g.fillRect(0,0,960,960)
 for(let y=0;y<960;y+=60)for(let x=0;x<960;x+=120){
  g.fillStyle='hsl('+[167,14,224][trial]+' 22% '+(27+r()*6)+'%)';g.fillRect(x+1,y+1,119,59)
  g.fillStyle='#d9e9cb1c';g.fillRect(x+2,y+2,116,1)
 }
 for(let i=0;i<24000;i++){
  g.fillStyle=r()<.5?'#d3e0bd12':'#0e292a22';g.fillRect(r()*960,r()*960,r()*7,1+r()*2)
 }
 paintGround(g,trial,960)
 for(let x of [145,815])for(let y of [160,800]){
  for(let i=0;i<240;i++){
   let a=r()*6.28,d=r()*130
   g.fillStyle=['#1c3938aa','#345446aa','#49644c99','#253e37aa'][i%4]
   g.beginPath();g.ellipse(x+Math.cos(a)*d,y+Math.sin(a)*d*.7,r()*22,10,0,0,7);g.fill()
  }
  for(let i=0;i<80;i++){
   let u=x+r()*220-110,v=y+r()*140-70
   g.strokeStyle='#9cab6d77';g.beginPath();g.moveTo(u,v);g.lineTo(u-4,v-9);g.lineTo(u+2,v-3);g.lineTo(u+6,v-12);g.stroke()
  }
 }
 // Lanterns and bamboo growing along the edges of the paving.
 for(const x of (typeof ter!=='undefined'&&ter.on?[]:[122,838]))for(const y of [246,714]){  // terrain.js draws real props
  g.save();g.translate(x,y)
  for(let j=0;j<6;j++){
   g.save();g.translate(r()*150-75,10+r()*30);g.rotate(r()*.6-.3)
   for(let v=0;v<4;v++){
    g.fillStyle='#183537';g.fillRect(-5,-v*32,10,30)
    g.fillStyle='#719466';g.fillRect(-3,-v*32,2,30)
    g.fillStyle='#33574c';g.fillRect(-6,-v*32,12,3)
   }
   for(let v=0;v<18;v++){
    const a=r()*6
    g.fillStyle=['#234439','#386053','#608366'][v%3]
    g.beginPath();g.ellipse(22*Math.cos(a),-86+26*Math.sin(a)+r()*20,24,4,a,0,7);g.fill()
   }
   g.restore()
  }
  g.fillStyle='#142b2b';g.fillRect(-19,12,38,10);g.fillRect(-12,-31,24,44)
  const light=g.createRadialGradient(0,-36,1,0,-36,100)
  light.addColorStop(0,trial===2?'#a9deffbb':'#ffae54bd');light.addColorStop(1,'#ef863200')
  g.fillStyle=light;g.fillRect(-100,-138,200,200)
  g.fillStyle='#1b2729';g.fillRect(-20,-59,40,46)
  g.fillStyle=trial===2?'#9cdcff':'#ffb252';g.fillRect(-16,-55,32,36)
  g.fillStyle='#fff2b9';g.fillRect(-10,-51,20,28)
  g.fillStyle='#583226';g.fillRect(-1,-55,2,36);g.fillRect(-16,-38,32,2)
  g.fillStyle='#13272b';g.beginPath();g.moveTo(-35,-55);g.lineTo(0,-82);g.lineTo(35,-55);g.fill()
  g.fillStyle='#bb9d62';g.fillRect(-34,-57,68,2);g.fillRect(-3,-87,6,8)
  g.restore()
 }
 g.translate(480,480);g.strokeStyle='#e7cd895e'
 for(let radius of [116,123,146,150]){
  g.beginPath();g.arc(0,0,radius,0,7);g.stroke()
 }
 for(let i=0;i<8;i++){
  g.rotate(Math.PI/4)
  for(let j=0;j<3;j++){
   g.fillStyle='#e7cd895e';g.fillRect(-24,85+j*8,20,4);g.fillRect(4,85+j*8,20,4)
   if(i&(1<<j))g.fillRect(-4,85+j*8,8,4)
  }
 }
 g.font='68px serif';g.textAlign='center';g.fillText(['道','火','月'][trial],0,22)
 for(let i=0;i<180;i++){
  g.fillStyle=['#d58144','#b14e2e','#dfa04c'][i%3];g.beginPath();g.ellipse(r()*960-480,r()*960-480,2,6,r()*6,0,7);g.fill()
 }
}
// Courts for stages 3-5 (wave 7): Reedmist Ferry 渡, Frostbell Monastery 雪, Jade Gate Frontier 关. Stages 0-2 keep the
// original drawing in makeCourt unchanged; any unknown stage index falls back to stage 0.
const landLook=[null,null,null,
 {base:'#3a4a4c',hue:180,sat:10,lit:30,edge:'#dfe8e41a',grain:['#e6ecdf12','#16262822'],ring:'#e7cd895e',glyph:'渡',specks:['#f2efe2','#c8b27a','#9fb0ac'],seed:331},
 {base:'#7d8a9a',hue:214,sat:14,lit:52,edge:'#ffffff26',grain:['#ffffff1c','#3a465820'],ring:'#5a3a2a7a',glyph:'雪',specks:['#ffffff','#e8eef6','#c4cfdb'],seed:577},
 {base:'#8a6c44',hue:36,sat:30,lit:40,edge:'#f0d8a81e',grain:['#f0d8a81a','#4a321c22'],ring:'#3e24147a',glyph:'关',specks:['#d8b880','#b8986a','#f0d8a8'],seed:919}
]
function landCourt(trial){
 const L=landLook[trial],g=tile.getContext('2d')
 let seed=L.seed
 const r=()=> (seed=seed*16807%2147483647)/2147483647
 const glow=(x,y,rad,col)=>{const q=g.createRadialGradient(x,y,1,x,y,rad);q.addColorStop(0,col);q.addColorStop(1,col.slice(0,7)+'00');g.fillStyle=q;g.fillRect(x-rad,y-rad,rad*2,rad*2)}
 g.setTransform(1,0,0,1,0,0);g.fillStyle=L.base;g.fillRect(0,0,960,960)
 for(let y=0;y<960;y+=60)for(let x=0;x<960;x+=120){
  g.fillStyle='hsl('+L.hue+' '+L.sat+'% '+(L.lit+r()*6)+'%)';g.fillRect(x+1,y+1,119,59)
  g.fillStyle=L.edge;g.fillRect(x+2,y+2,116,1)
 }
 for(let i=0;i<24000;i++){g.fillStyle=r()<.5?L.grain[0]:L.grain[1];g.fillRect(r()*960,r()*960,r()*7,1+r()*2)}
 g.lineCap='round'
 if(trial===3)for(let i=0;i<70;i++){
  // standing water over the planks: soft ripple rings
  const x=r()*960,y=r()*960,s=6+r()*26
  g.strokeStyle='#d6e0da26';g.lineWidth=1.5;g.beginPath();g.ellipse(x,y,s,s*.42,0,0,7);g.stroke()
  g.strokeStyle='#d6e0da14';g.beginPath();g.ellipse(x,y,s*1.6,s*.68,0,0,7);g.stroke()
 }
 paintGround(g,trial,960)
 // the four garden spots: reed beds / snow mounds / dune ripples
 for(const x of [145,815])for(const y of [160,800]){
  if(trial===3){
   for(let i=0;i<160;i++){
    const a=r()*6.28,d=r()*120
    g.fillStyle=['#2a3a3caa','#33484aaa','#41585899','#2e4042aa'][i%4]
    g.beginPath();g.ellipse(x+Math.cos(a)*d,y+Math.sin(a)*d*.7,6+r()*20,8,0,0,7);g.fill()
   }
   for(let i=0;i<150;i++){
    const u=x+r()*200-100,v=y+r()*120-50,hgt=14+r()*24,lean=r()*10-5
    g.strokeStyle=i%2?'#c8b27a99':'#a89260aa';g.lineWidth=1.4
    g.beginPath();g.moveTo(u,v);g.quadraticCurveTo(u+lean*.3,v-hgt*.6,u+lean,v-hgt);g.stroke()
    if(i%5===0){g.fillStyle='#8a7246bb';g.beginPath();g.ellipse(u+lean,v-hgt-3,1.6,4.5,lean*.05,0,7);g.fill()}
   }
  }else if(trial===4){
   for(let i=0;i<46;i++){
    const a=r()*6.28,d=r()*110,u=x+Math.cos(a)*d,v=y+Math.sin(a)*d*.7,s=10+r()*26
    g.fillStyle='#6e7a8a88';g.beginPath();g.ellipse(u+4,v+5,s,s*.5,0,0,7);g.fill()
    g.fillStyle='#e8eef6cc';g.beginPath();g.ellipse(u,v,s,s*.5,0,0,7);g.fill()
    g.fillStyle='#ffffff66';g.beginPath();g.ellipse(u-s*.25,v-s*.15,s*.5,s*.18,0,0,7);g.fill()
   }
  }else{
   for(let i=0;i<34;i++){
    const u=x+r()*220-110,v=y+r()*150-75,s=16+r()*30
    g.strokeStyle=i%3?'#c8a87088':'#6e502e55';g.lineWidth=2.2
    g.beginPath();g.moveTo(u-s,v);g.quadraticCurveTo(u,v-s*.35,u+s,v+2);g.stroke()
   }
   for(let i=0;i<7;i++){
    const u=x+r()*180-90,v=y+r()*110-55
    for(let j=0;j<12;j++){
     const a=-1.57+(r()-.5)*2.2,len=8+r()*14
     g.strokeStyle='#6a4a36aa';g.lineWidth=1.3;g.beginPath();g.moveTo(u,v);g.lineTo(u+Math.cos(a)*len,v+Math.sin(a)*len);g.stroke()
     g.fillStyle='#c88a8a99';g.beginPath();g.arc(u+Math.cos(a)*len,v+Math.sin(a)*len,1.8,0,7);g.fill()
    }
   }
  }
 }
 // props in the four lantern slots
 for(const x of (typeof ter!=='undefined'&&ter.on?[]:[122,838]))for(const y of [246,714]){  // terrain.js draws real props
  g.save();g.translate(x,y)
  if(trial===3){
   // a moored ferry boat with a straw awning, then a red paper lantern on a post
   const bx=(x<480?1:-1)*(40+r()*30),by=34+r()*20
   g.save();g.translate(bx,by);g.rotate(r()*.3-.15)
   g.strokeStyle='#d6e0da30';g.lineWidth=2;g.beginPath();g.ellipse(0,6,92,22,0,0,7);g.stroke()
   g.fillStyle='#1c2526';g.beginPath();g.moveTo(-78,-4);g.quadraticCurveTo(0,26,78,-4);g.quadraticCurveTo(70,10,0,14);g.quadraticCurveTo(-70,10,-78,-4);g.fill()
   g.fillStyle='#4a3a2a';g.beginPath();g.moveTo(-70,-4);g.quadraticCurveTo(0,10,70,-4);g.quadraticCurveTo(0,4,-70,-4);g.fill()
   g.fillStyle='#8a7650';g.beginPath();g.moveTo(-26,-2);g.quadraticCurveTo(0,-34,30,-2);g.closePath();g.fill()
   g.strokeStyle='#6a5a3a';g.lineWidth=1.2;for(let j=-2;j<=2;j++){g.beginPath();g.moveTo(j*10,-2);g.lineTo(j*7,-24+Math.abs(j)*3);g.stroke()}
   g.strokeStyle='#c8402c';g.lineWidth=1.5;g.beginPath();g.moveTo(-26,-2);g.lineTo(-40,-14);g.stroke()
   g.restore()
   g.fillStyle='#2a2420';g.fillRect(-3,-70,6,86);g.fillRect(-14,-72,22,4)
   glow(0,-48,96,'#ffb070bd')
   g.fillStyle='#c8402c';g.beginPath();g.ellipse(-10,-50,9,12,0,0,7);g.fill()
   g.fillStyle='#ffd8a8';g.beginPath();g.ellipse(-10,-50,4,8,0,0,7);g.fill()
   g.fillStyle='#2a2420';g.fillRect(-14,-63,8,2);g.fillRect(-14,-39,8,2)
  }else if(trial===4){
   // snow-laden pines, then a stone lantern in red lacquer with a snow cap
   for(let j=0;j<5;j++){
    g.save();g.translate(r()*150-75,10+r()*30);const s=.7+r()*.5;g.scale(s,s)
    g.fillStyle='#3a2a20';g.fillRect(-3,-20,6,24)
    for(let v=0;v<4;v++){
     const w=34-v*7,yy=-18-v*22
     g.fillStyle='#2e4038';g.beginPath();g.moveTo(-w,yy);g.lineTo(0,yy-30);g.lineTo(w,yy);g.fill()
     g.fillStyle='#e8eef6';g.beginPath();g.moveTo(-w*.8,yy-6);g.lineTo(0,yy-30);g.lineTo(w*.8,yy-6);g.quadraticCurveTo(0,yy-14,-w*.8,yy-6);g.fill()
    }
    g.restore()
   }
   g.fillStyle='#4a2420';g.fillRect(-19,12,38,10);g.fillRect(-10,-31,20,44)
   glow(0,-36,100,'#ffcf8abd')
   g.fillStyle='#8a2a22';g.fillRect(-20,-59,40,46)
   g.fillStyle='#ffcf8a';g.fillRect(-12,-53,24,30)
   g.fillStyle='#fff2d0';g.fillRect(-7,-49,14,22)
   g.fillStyle='#3a1a18';g.beginPath();g.moveTo(-34,-57);g.lineTo(0,-82);g.lineTo(34,-57);g.fill()
   g.fillStyle='#eef2f8';g.beginPath();g.moveTo(-30,-61);g.lineTo(0,-82);g.lineTo(30,-61);g.quadraticCurveTo(0,-70,-30,-61);g.fill()
   g.fillStyle='#e8eef6cc';g.beginPath();g.ellipse(0,20,34,9,0,0,7);g.fill()
  }else{
   // a rammed-earth wall stub, a torn war banner, then an iron brazier
   const wx=(x<480?1:-1)*(55+r()*20)
   g.fillStyle='#7a5a38';g.fillRect(wx-40,-36,80,48)
   g.fillStyle='#9a7a50';g.fillRect(wx-40,-44,80,10)
   g.strokeStyle='#6a4a2c';g.lineWidth=1.5;for(let j=0;j<4;j++){g.beginPath();g.moveTo(wx-40,-26+j*11);g.lineTo(wx+40,-26+j*11);g.stroke()}
   const fx=-wx*.55
   g.fillStyle='#3a2a1a';g.fillRect(fx-2,-120,4,132)
   g.fillStyle='#7a2a20';g.beginPath();g.moveTo(fx+2,-116);g.lineTo(fx+40,-112);g.lineTo(fx+36,-78);g.lineTo(fx+28,-84);g.lineTo(fx+22,-74);g.lineTo(fx+14,-82);g.lineTo(fx+2,-76);g.fill()
   g.fillStyle='#3aa89a';g.fillRect(fx+2,-116,38,3)
   g.fillStyle='#2a2420';g.fillRect(-15,-8,3,26);g.fillRect(12,-8,3,26);g.fillRect(-2,-8,3,28)
   glow(0,-28,110,'#ffb050c4')
   g.fillStyle='#3a3230';g.beginPath();g.moveTo(-22,-20);g.lineTo(22,-20);g.lineTo(14,-4);g.lineTo(-14,-4);g.fill()
   g.fillStyle='#ff8a3a';g.beginPath();g.moveTo(-16,-20);g.quadraticCurveTo(-8,-48,0,-30);g.quadraticCurveTo(6,-56,10,-34);g.quadraticCurveTo(16,-42,16,-20);g.fill()
   g.fillStyle='#ffe0a0';g.beginPath();g.moveTo(-8,-20);g.quadraticCurveTo(0,-38,6,-20);g.fill()
  }
  g.restore()
 }
 g.lineWidth=1;g.translate(480,480);g.strokeStyle=L.ring
 for(let radius of [116,123,146,150]){g.beginPath();g.arc(0,0,radius,0,7);g.stroke()}
 for(let i=0;i<8;i++){
  g.rotate(Math.PI/4)
  for(let j=0;j<3;j++){
   g.fillStyle=L.ring;g.fillRect(-24,85+j*8,20,4);g.fillRect(4,85+j*8,20,4)
   if(i&(1<<j))g.fillRect(-4,85+j*8,8,4)
  }
 }
 g.font='68px serif';g.textAlign='center';g.fillText(L.glyph,0,22)
 for(let i=0;i<180;i++){
  g.fillStyle=L.specks[i%3];g.beginPath();g.ellipse(r()*960-480,r()*960-480,2,trial===4?2:trial===5?3:6,r()*6,0,7);g.fill()
 }
 g.lineCap="butt";g.lineWidth=1
}
makeCourt()
function court(p){
 let left=Math.floor((p.x-W/2+480)/960)*960-480
 let top=Math.floor((p.y-H/2+480)/960)*960-480
 for(let x=left;x<p.x+W/2;x+=960)for(let y=top;y<p.y+H/2;y+=960)c.drawImage(tile,x,y)
}
