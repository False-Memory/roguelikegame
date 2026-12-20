// Keep the terrace under the hero as the court changes shape.
const panorama=new Image()
panorama.src='assets/sect-hall.webp'
function vista(){
 const mobile=canvas.clientWidth<=760
 c.fillStyle='#0b1719'
 c.fillRect(0,0,W,H)
 if(panorama.complete&&panorama.naturalWidth){
  const aspect=panorama.naturalWidth/panorama.naturalHeight
  if(mobile){
   // The panel starts at 30vh. Frame the hero above it and fade into the panel surround.
   const h=H*.38,w=Math.max(W,h*aspect),height=w/aspect
   c.drawImage(panorama,Math.min(0,W*.5-w*.26),(h-height)*.8,w,height)
   const shade=c.createLinearGradient(0,H*.30,0,h)
   shade.addColorStop(0,'#0b171900')
   shade.addColorStop(1,'#0b1719')
   c.fillStyle=shade
   c.fillRect(0,H*.30,W,H)
  }else{
   const w=Math.max(W,H*aspect),h=w/aspect
   c.drawImage(panorama,(W-w)*.27,(H-h)*.81,w,h)
  }
 }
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
