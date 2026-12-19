// STUB of the two hall.js helpers the HUD uses (loaded after hud.js, like the real hall.js).
function artGlyph(def,opts={}){
 const el=document.createElement('span')
 el.className='glyph'+(opts.size?' '+opts.size:'')+(opts.awake?' awake':'')+(opts.fused?' fused':'')+(opts.locked?' locked':'')
 el.style.setProperty('--c',def.color);el.textContent=def.glyph
 return el
}
function itemTile(it,onClick){
 const b=document.createElement(onClick?'button':'div'),r=rarities[it.rarity]
 b.className='tile';b.style.setProperty('--r',r[1])
 b.innerHTML='<b>'+slots.find(s=>s.id===it.slot).glyph+'</b><small>T'+it.tier+'</small>'+(it.plus?'<i>+'+it.plus+'</i>':'')
 b.title=it.name+' · '+r[0]
 return b
}
// A backdrop that looks roughly like the arena, so HUD legibility can be judged in screenshots.
function hudStubDraw(){
 const W=canvas.clientWidth,H=canvas.clientHeight
 c.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0)
 for(let x=-480;x<W;x+=960)for(let y=-300;y<H;y+=960)c.drawImage(tile,x,y)
 for(let i=0;i<34;i++){
  const x=(i*197)%W,y=(i*113+40)%H
  c.fillStyle=i%5?'#662d29':'#aa5140';c.beginPath();c.arc(x,y,14,0,7);c.fill()
  if(i%3===0){c.fillStyle='#58dfb3';c.fillRect(x+30,y+18,8,8)}
 }
 c.fillStyle='#204448';c.beginPath();c.arc(W/2,H/2,20,0,7);c.fill()
 c.strokeStyle='#9dffdfaa';c.lineWidth=2;c.beginPath();c.arc(W/2,H/2+12,30,0,7);c.stroke()
}
window.addEventListener('load',()=>{ready();hudStubDraw()})
window.addEventListener('resize',()=>setTimeout(hudStubDraw,50))
