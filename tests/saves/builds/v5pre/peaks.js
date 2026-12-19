// A layered ink landscape, composed once per viewport.
const panorama=document.createElement('canvas')
function mountains(){
 const g=panorama.getContext('2d'),mobile=canvas.clientWidth<=680
 const w=panorama.width=1600,h=panorama.height=mobile?2400:Math.round(1600*H/W)
 const y0=mobile?h*0.41:h*.81,x0=mobile?800:432
 let seed=791
 const rand=()=> (seed=seed*16807%2147483647)/2147483647
 function shape(color,...a){
  g.fillStyle=color;g.beginPath()
  for(let i=0;i<a.length;i+=2)g.lineTo(a[i],a[i+1])
  g.closePath();g.fill()
 }
 function fade(a,b,top,bottom){
  const grad=g.createLinearGradient(0,a,0,b)
  grad.addColorStop(0,top);grad.addColorStop(1,bottom);return grad
 }
 g.fillStyle=fade(0,y0,'#abb9ad','#ffe4b4');g.fillRect(0,0,w,h)
 const sunX=x0+145,sunY=y0*.38,R=Math.min(194,y0*.29)
 g.fillStyle=fade(sunY-R,sunY+R,'#ca4229','#eb9861')
 g.beginPath();g.arc(sunX,sunY,R,0,7);g.fill()
 for(let j=0;j<70;j++){
  let x=rand()*w,y=rand()*y0*.72
  shape('#fff2cc4a',x-350,y,x+80,y-5,x+240,y,x+70,y+4)
 }
 function tree(x,y,s,k){
  shape(k,x-2,y,x,y-s,x+3,y)
  for(let j=0;j<7;j++){
   let b=s*(.07+j*.03),v=y-s+j*s*.12
   shape(k,x,v-s*.14,x-b,v+s*.14,x,v+s*.09,x+b,v+s*.18)
  }
 }
 for(let j=0;j<5;j++){
  let base=y0*(.39+.17*j),noise=0,pts=[]
  const k=['#a3aaa0','#7e918b','#537275','#305358','#142f36'][j]
  for(let x=0;x<=w;x+=3){
   noise=noise*.96+rand()*14-7
   let y=base+noise+y0*(.11*Math.sin(x/117+j*2)+.05*Math.cos(x/41+j)+.08*Math.sin(x/237))
   if(j===3&&x<355)y-=y0*.22*(1-x/355)
   pts.push(x,y)
   if(j>1&&rand()<.45)tree(x,y+6,12+rand()*j*15,k)
  }
  shape(fade(base-y0*.17,base+y0*.21,k,j===4?'#0c252b':'#e5dfc4'),...pts,w,h,0,h)
  for(let i=0;i<pts.length;i+=2){
   let x=pts[i],y=pts[i+1];shape('#112c310e',x,y,x-40,y+rand()*170,x+8,y+3)
  }
 }
 const dark='#172f32'
 g.save();g.translate(155,y0*.68);g.scale(.85,.85)
 shape(dark,-6,0,0,-335,6,0)
 for(let i=0;i<5;i++){
  let y=-i*49,b=65-i*7
  g.fillStyle=dark;g.fillRect(-b,y-48,b*2,53)
  shape(dark,-b*1.65,y-63,-b,y-57,0,y-91,b,y-57,b*1.65,y-63,b,y-40,-b,y-40)
  for(let j=-2;j<=2;j++){g.fillStyle='#f8b563';g.fillRect(j*b*.34-3,y-31,6,14)}
 }
 g.restore()
 for(let j=0;j<13;j++){
  let x=620+rand()*330,y=45+rand()*y0*.29,s=4+rand()*10
  shape(dark,x-s,y-6,x,y,x+s,y-6,x,y+3)
 }
 shape('#10272d',0,y0+45,x0-220,y0+4,x0+190,y0-5,x0+270,y0+32,x0+202,y0+72,x0+330,h,0,h)
 for(let j=0;j<420;j++){
  let x=rand()*(x0+210),y=y0+rand()*118
  shape('#d3c79222',x,y,x+rand()*70,y+4,x+7,y+6)
 }
 function twig(x,y,a,len,t){
  const X=x+Math.cos(a)*len,Y=y+Math.sin(a)*len
  shape('#15292b',x,y-t,x,y+t,X,Y+t*.6,X,Y-t*.6)
  if(t>2){twig(X,Y,a+rand()*.65-.35,len*.78,t*.64);twig(X,Y,a+rand()*1.9-1,len*.66,t*.59)}
  else for(let i=0;i<24;i++){
   let u=X+(rand()-.5)*105,v=Y+rand()*42
   shape(['#7f2920','#ac3822','#d55d2e','#a13824'][i%4],u,v,u-11,v-10,u,v-6,u+4,v-17,u+7,v-5,u+17,v-9,u+10,v+3)
  }
 }
 twig(-30,32,.06,147,21);twig(-26,130,-.31,105,14)
 twig(w+28,90,3.3,220,27)
 const data=g.getImageData(0,0,w,h)
 for(let i=0;i<data.data.length;i+=4){
  let n=rand()*16-8
  for(let j=0;j<3;j++)data.data[i+j]+=n
 }
 g.putImageData(data,0,0)
}
let lastSize=''
function vista(){
 let size=W+'-'+H
 if(lastSize!==size){mountains();lastSize=size}
 c.drawImage(panorama,0,0,W,H)
 leaves(58)
}
function leaves(n){
 let t=performance.now()/1000
 for(let i=0;i<n;i++){
  c.save()
  c.translate((i*317+t*33+Math.sin(t+i)*22)%W,(i*139+t*(24+i%25))%H)
  c.rotate(t*1.5+i)
  c.fillStyle=['#ea663ddd','#f0b262bb','#bc432bce'][i%3]
  c.beginPath();c.ellipse(0,0,2+Math.sin(t+i),7,0,0,7);c.fill();c.restore()
 }
}
