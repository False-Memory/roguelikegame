// `c` is a let so the 3D renderer (r3core.js) can point the 2D drawing code at its paint planes for a moment.
const canvas=document.querySelector('canvas:not(#gl)')
let c=canvas.getContext('2d')
let W,H,scale
function resize(){
 scale=Math.min(1.25,Math.max(.62,canvas.clientWidth/1250))
 W=canvas.clientWidth/scale;H=canvas.clientHeight/scale
 canvas.width=canvas.clientWidth*devicePixelRatio;canvas.height=canvas.clientHeight*devicePixelRatio
 c.setTransform(scale*devicePixelRatio,0,0,scale*devicePixelRatio,0,0)
}
new ResizeObserver(resize).observe(canvas)
resize()
const tile=document.createElement('canvas')
tile.width=tile.height=960
function makeCourt(trial=0){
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
 for(const x of [122,838])for(const y of [246,714]){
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
makeCourt()
function court(p){
 let left=Math.floor((p.x-W/2+480)/960)*960-480
 let top=Math.floor((p.y-H/2+480)/960)*960-480
 for(let x=left;x<p.x+W/2;x+=960)for(let y=top;y<p.y+H/2;y+=960)c.drawImage(tile,x,y)
}
