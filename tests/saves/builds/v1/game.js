const $=s=>document.querySelector(s), modal=$('dialog')
function fighter(enemy){
 const robe=enemy?'#662d29':'#204448',light=enemy?'#aa5140':'#45827b',ink='#101c21'
 return `<svg viewBox="0 0 360 300" preserveAspectRatio="none" fill="${ink}">
 <path d="M158 182L120 243 86 282 61 297 107 297 111 286 179 237 194 192M179 199L226 240 243 296 291 296 264 283 251 218 214 183"/>
 <path fill="${robe}" d="M164 143Q135 196 31 255L87 244 54 265 146 248 178 203 170 250 200 239 214 211 270 230 210 146Z"/>
 <path d="M166 149L80 249 143 227 118 249 174 233 188 178 212 213 240 218 199 147"/>
 <path fill="${light}" d="M167 159Q109 230 56 245L129 219 115 235 185 164 163 223 196 164 244 213 204 152"/>
 <path d="M181 80Q150 74 117 124L56 149 92 191 150 162 172 146 210 157 214 105Z"/>
 <path fill="${robe}" d="M179 75L135 106 146 145 111 178 163 159 205 155 221 102 196 80"/>
 <path fill="${light}" d="M159 94L194 139 178 145 141 111 127 127 79 149 126 135 152 139 180 156 209 101 201 91 192 124"/>
 <path d="M167 84L168 47Q178 19 209 42L213 58 219 65 213 68 210 81 199 81 195 96Z"/>
 <path fill="#d5aa7c" d="M196 53L212 55 212 61 218 65 211 67 211 71 192 64Z"/>
 <path d="M201 59L213 58 207 61Z"/>
 ${enemy?'<path d="M110 58L184 10 263 55 211 62Z"/><path fill="#a98457" d="M119 54L184 10 251 51 188 44Z"/><path d="M182 15L147 48 174 44Z"/>':'<circle cx="169" cy="32" r="16"/><path d="M173 39Q139 23 112 71T31 86Q82 115 126 76T174 54"/><path stroke="#bd935d" stroke-width="6" d="M155 40L180 32"/>'}
 <path fill="#af3224" d="M201 85L172 70Q122 91 90 67T0 63Q41 51 81 82T173 90L202 100Z"><animate attributeName="d" dur="3s" repeatCount="indefinite" values="M201 85L172 70Q122 91 90 67T0 63Q41 51 81 82T173 90L202 100Z;M201 85L172 70Q122 67 90 82T0 69Q41 101 81 97T173 90L202 100Z;M201 85L172 70Q122 91 90 67T0 63Q41 51 81 82T173 90L202 100Z"/></path>
 <path d="M156 143L211 150 210 165 155 155Z"/><path fill="#c39b5f" d="M190 150L205 151 202 161 188 159Z"/>
 <path fill="${robe}" d="M203 94L228 116 262 115 247 177 200 151 185 124Z"/>
 <path d="M194 111L224 131 260 116 242 166 210 147Z"/>
 <path fill="${light}" d="M199 95L227 114 259 112 223 124Z"/>
 <path fill="#f9f3d9" stroke="#344548" stroke-width="1" d="M276 109L358 18 352 37 282 117Z"/>
 <path stroke="#282528" stroke-width="8" d="M237 150L281 107"/><path stroke="#c09351" stroke-width="6" d="M263 95L292 122"/>
 <path fill="#cca67e" d="M250 118L265 112 271 124 257 136 249 131Z"/></svg>`
}

function sprite(svg){
 const img=new Image()
 img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace('<svg','<svg xmlns="http://www.w3.org/2000/svg" width="360" height="300"'))
 return img
}
const sprites=[null,sprite(fighter(true))]
const saveKey='mistbound.survival.v1'
let account={jade:0,ranks:[0,0,0,0],best:0,fame:0,wins:0},persistent=true
try{Object.assign(account,JSON.parse(localStorage.getItem(saveKey)))}catch{persistent=false}
function save(){
 try{localStorage.setItem(saveKey,JSON.stringify(account))}catch{persistent=false}
}
const keys=new Set(),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
let hazards,nextStorm
let p,foes,shots,drops,effects,time,kills,earned,state,spawnIn,boss,stick,summary
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
function ready(){
 const [life,power,speed,reach]=account.ranks
 p={x:0,y:0,max:80+life*12,hp:80+life*12,speed:195+speed*12,pickup:100+reach*20,
 damage:13+power*2,rate:.49,fire:0,count:1,pierce:1,inv:0,dash:0,cool:0,dx:1,dy:0,
 mastery:rankIndex()>=4?2:1,seal:false,evolved:false,echo:0,xp:0,level:1,goal:5,ring:0,pulse:0,face:1}
 hazards=[];nextStorm=25;state='ready';time=kills=earned=spawnIn=0;boss=stick=null;summary=''
 foes=[];shots=[];drops=[];effects=[];keys.clear()
 document.body.classList.add('home');$('#intro').hidden=false;$('#notice').textContent='';selectHero(chosen);hud()
}
function spawn(angle=Math.random()*Math.PI*2,preview=false,type=''){
 const dx=Math.cos(angle),dy=Math.sin(angle)
 const radius=Math.min(W/2/Math.abs(dx),H/2/Math.abs(dy))
 const d=preview?radius*.75:radius+45
 const kind=type||(time>40&&Math.random()<.16?'guard':time>15&&Math.random()<.24?'scout':'bandit')
 const master=kind==='master',heavy=kind==='guard',fast=kind==='scout'
 const hp=master?2300:Math.floor((heavy?45:fast?9:13)*(1+time/170))
 const e={kind,x:p.x+dx*d,y:p.y+dy*d,hp,max:hp,r:master?36:heavy?24:fast?14:18,
 speed:master?106:heavy?53+time*.23:fast?166+time*.32:74+time*.36,hit:0,charge:3}
 if(stage===1)e.speed*=1.15
 if(stage===2)e.hp=e.max=Math.ceil(e.hp*1.35)
 foes.push(e);return e
}
function hud(){
 $('#pause').setAttribute('aria-label',state==='ready'?'How to play':'Pause')
 $('#pause').textContent=state==='ready'?'?':'Ⅱ'
 $('#shop').textContent='◆ '+(account.jade+jadeReward())+' Jade'
 $('#gear').textContent=p.evolved?heroes[chosen].art+(p.chime?' + Chime':''):heroes[chosen].weapon+' '+p.mastery+'/4'+(p.seal?' ◆':'')
 if(time>noticeUntil)$('#notice').textContent=''
 $('#timer').textContent=clock(time)
 $('#wave').textContent=boss?'FINAL DUEL':state==='ready'?'BAMBOO COURT':'WAVE '+(1+Math.floor(time/30))+' / 6'
 $('#life').textContent='HEALTH  '+p.hp+' / '+p.max
 $('#hp').value=p.hp/p.max;$('#level').textContent='LEVEL '+p.level+' · QI '+p.xp+' / '+p.goal
 $('#xp').value=p.xp/p.goal;$('#score').textContent=kills+' DEFEATED'
 $('#dash').disabled=p.cool>0
 $('#dash').textContent=p.cool>0?'Wind Step · '+p.cool.toFixed(1)+'s':'Wind Step · Space'
}
function show(title,sub,body,options){
 keys.clear();stick=null
 $('#kicker').textContent=sub;$('h2').textContent=title;$('#content').innerHTML=body
 for(const [label,fn] of options){
  const b=document.createElement('button');b.innerHTML=label;b.disabled=fn===null
  b.onclick=()=>{modal.close();fn?.()};$('#content').append(b)
 }
 modal.showModal()
}
modal.oncancel=e=>{e.preventDefault();if(state==='paused')resume();else if(state==='ready')modal.close()}
const paths=[['Iron Body','+12 maximum health'],['Sword Heart','+2 damage per hit'],['Cloud Stride','+12 movement speed'],['Spirit Well','+20 pickup range']]
function shop(){
 if(state==='running'){pauseGame();return}
 show(summary?'Run complete':'Cultivation hall','◆ '+account.jade+' JADE · PERMANENT UPGRADES',
 '<p>'+(summary||'Spend Jade earned from defeating enemies.')+'</p><p>Best survival time '+clock(account.best)+(persistent?'':' · Storage unavailable, session only')+'</p>',
 [...paths.map(([name,desc],i)=>{
  const rank=account.ranks[i],price=10+rank*30
  return [name+'  '+rank+'/5 · '+(rank===5?'Mastered':'◆ '+price)+'<span>'+desc+'</span>',
   rank<5&&price<=account.jade?()=>{account.jade-=price;account.ranks[i]++;save();hud();shop()}:null]
 }),[summary?'Return to courtyard':'Back',ready]])
}
function end(won=false){
 if(!['running','paused'].includes(state))return
 state='over'
 const oldRank=rankIndex(),gain=kills+(won?50:0)
 account.fame+=gain
 if(won){earned+=40;account.wins++}
 earned=jadeReward()
 account.jade+=earned;account.best=Math.max(account.best,Math.floor(time))
 summary=(won?'Summit Master defeated!':'Journey ended')+' · '+clock(time)+' · '+kills+' defeated · +'+earned+' Jade · +'+gain+' Renown'+(rankIndex()>oldRank?'<br>New rank · '+realms[rankIndex()][1]+' — '+realms[rankIndex()][2]:'')
 earned=0;save();hud();shop()
}
function resume(){state='running';modal.close()}
function pauseGame(){
 if(state!=='running')return
 state='paused'
 show('Journey paused','◆ '+jadeReward()+' JADE EARNED',recipe()+'<p>Move with WASD, arrows or drag. Space dashes through enemies. Attacks are automatic. Collect green qi to learn arts. Avoid red circles before they fill. Defeat the master after 3 minutes.</p>',[['Resume',resume],['End run and bank Jade',()=>end()]])
}
$('#shop').onclick=shop;$('#pause').onclick=()=>state==='ready'?show('How to play','HOW TO PLAY','<p>Move with WASD, arrows or drag. Attacks are automatic. Use Space or Wind Step to dash. Collect green qi to learn temporary arts.</p><p>Earn Jade from kills. Spend it after a run on permanent upgrades. Pause to end a run early and keep your earnings.</p>',[['Back']]):pauseGame()
function levelUp(){
 p.xp-=p.goal;p.goal+=5;p.level++;state='choosing'
 let pool=[
 ['Thunder Hand','Attack 15% faster',()=>p.rate=Math.max(.13,p.rate*.85)],
 ['Tiger Fang','+6 damage to every hit',()=>p.damage+=6],
 ['Jade Bell','Deal 18 more pulse damage every 2 seconds',()=>p.ring+=18],
 ['Spring Dew','+20 max health and restore 45',()=>{p.max+=20;p.hp=Math.min(p.max,p.hp+45)}],
 ['Gathering Mist','+55 qi pickup range',()=>{p.pickup+=55;p.mist=true}]]
 if(p.rate<=.13)pool.shift()
 if(p.ring>=54&&!p.mist)pool=pool.filter(item=>item[0]!=='Jade Bell')
 if(chosen!==2)pool.push(['Sword Rain','Fire another projectile',()=>p.count++])
 if(!chosen)pool.push(['Silk Thread','Pierce one additional enemy',()=>p.pierce++])
 const options=[]
 if(p.mastery<4)options.push(['Weapon mastery '+(p.mastery+1)+'/4','+5 damage · Progress toward evolution',()=>{p.mastery++;p.damage+=5}])
 if(!p.seal&&p.mastery>=2)options.push(['Spirit Seal','+12% attack speed · Required for evolution',()=>{p.seal=true;p.rate*=.88}])
 if(p.ring>=54&&!p.mist&&options.length<3)options.push(pool.splice(pool.findIndex(item=>item[0]==='Gathering Mist'),1)[0])
 while(options.length<3)options.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0])
 show('Choose an art','LEVEL '+p.level+' · THIS RUN ONLY',p.evolved&&p.chime?'':recipe(),options.map(([name,desc,fn])=>
  [name+'<span>'+desc+'</span>',()=>{fn();checkArt();resume()}]))
}
function start(){
 if(state!=='ready')return
 document.body.classList.remove('home')
 makeCourt(stage)
 sprites[0]=sprite(avatar(chosen))
 p.max+=chosen===1?-15:chosen===2?30:0;p.hp=p.max
 p.damage+=(p.mastery-1)*5
 if(chosen===1){p.speed*=1.12;p.rate=.68}
 if(chosen===2)p.rate=.72
 if(rankIndex()>=5)p.ring=18
 p.pierce=2
 resize()
 for(const angle of [-.48,0,.48]){spawn(angle,true);spawn(Math.PI+angle,true)}
 state='running';$('#intro').hidden=true;canvas.parentElement.scrollTop=0
 announce('Move · WASD or drag    /    Dash · Space')
 hud()
}
function dash(){
 if(state!=='running'||p.cool>0)return
 p.dash=.17;p.inv=.32;p.cool=chosen===0?1.82:2.6
}
$('#dash').onclick=dash
const movement=['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright']
window.onkeydown=e=>{
 const k=e.key.toLowerCase()
 if(modal.open)return
 if(movement.includes(k)){e.preventDefault();start();keys.add(k)}
 if(k===' '&&state==='running'){e.preventDefault();dash()}
 if(k==='escape'||k==='p'){e.preventDefault();pauseGame()}
}
window.onkeyup=e=>keys.delete(e.key.toLowerCase())
window.onblur=()=>{keys.clear();stick=null;pauseGame()}
canvas.onpointerdown=e=>{
 if(stick||modal.open)return
 start();canvas.setPointerCapture(e.pointerId)
 stick={id:e.pointerId,x:e.offsetX/scale,y:e.offsetY/scale,dx:0,dy:0}
}
canvas.onpointermove=e=>{
 if(stick?.id===e.pointerId){stick.dx=e.offsetX/scale-stick.x;stick.dy=e.offsetY/scale-stick.y}
}
canvas.onlostpointercapture=e=>{if(stick?.id===e.pointerId)stick=null}
function hit(e,n){
 e.hp-=n;e.hit=.11;effects.push({x:e.x,y:e.y,life:.32,damage:n})
 if(e.hp>0)return
 kills++;if(kills%4===1||e.kind==='guard')earned++
 drops.push({x:e.x,y:e.y,value:e.kind==='guard'?3:1})
}
function tick(dt){
 time+=dt;spawnIn-=dt
 if(time>=180&&!boss){nextStorm=time+1;boss=spawn(0,false,'master');announce('The Summit Master approaches')}
 if(time>=nextStorm){
  nextStorm=time+(boss?3:stage===1?6:stage===2?8:13)
  const count=boss?8:stage===2?7:4
  for(let i=0;i<count;i++){
   const a=i*2.4+time,r=i===0?0:90+i*24
   hazards.push({x:p.x+Math.cos(a)*r,y:p.y+Math.sin(a)*r,life:1.35,r:stage===2?94:72})
  }
 }
 hazards=hazards.filter(mark=>{
  mark.life-=dt
  if(mark.life>0)return true
  burst(mark,mark.r,'#ff784e')
  if(p.inv<=0&&dist(mark,p)<mark.r){
   p.hp=Math.max(0,p.hp-15);p.inv=.62
  }
  return false
 })
 if(!p.hp){end();return}
 if(spawnIn<=0){
  spawnIn=Math.max(.16,.85-time*.0045)
  if(foes.length<130){spawn();if(time>=60&&!boss)spawn()}
 }
 let dx=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'))
 let dy=Number(keys.has('s')||keys.has('arrowdown'))-Number(keys.has('w')||keys.has('arrowup'))
 if(stick&&Math.hypot(stick.dx,stick.dy)>6){dx=stick.dx;dy=stick.dy}
 const mag=Math.hypot(dx,dy)
 if(mag&&p.dash<=0){p.dx=dx/mag;p.dy=dy/mag;if(dx)p.face=Math.sign(dx)}
 p.moving=!!mag
 const step=dt*(p.dash>0?820:mag?p.speed:0)
 p.x+=step*p.dx;p.y+=step*p.dy
 for(let k of ['inv','dash','cool','fire','pulse'])p[k]-=dt
 let target,nearest=Infinity
 for(const e of foes){
  const d=dist(e,p)||.01
  if(d>Math.hypot(W,H)*.8+160&&e!==boss){e.gone=true;continue}
  e.hit-=dt
  if(e===boss){
   e.speed=(d>Math.min(W,H)*.47?p.speed+85:106)*(stage===1?1.15:1)
   e.charge-=dt
   if(e.charge<=0){e.charge=3;e.vx=(p.x-e.x)/d;e.vy=(p.y-e.y)/d}
  }
  if(e===boss&&e.charge>2.55&&e.vx!==undefined){e.x+=e.vx*520*dt;e.y+=e.vy*520*dt}
  else{
   e.x+=(p.x-e.x)/d*e.speed*dt;e.y+=(p.y-e.y)/d*e.speed*dt
  }
  for(const other of foes){
   if(other===e)break
   const gap=e.r+other.r,ax=e.x-other.x,ay=e.y-other.y
   if(Math.abs(ax)>=gap||Math.abs(ay)>=gap)continue
   const len=Math.hypot(ax,ay)||1
   if(len<gap){
    const force=(gap-len)*.3/len
    e.x+=ax*force;e.y+=ay*force;other.x-=ax*force;other.y-=ay*force
   }
  }
  if(d<nearest){nearest=d;target=e}
  if(d<e.r+14&&p.inv<=0){
   p.hp=Math.max(0,p.hp-(e===boss?24:e.kind==='guard'?16:10));p.inv=.62
   if(!p.hp){end();return}
  }
 }
 foes=foes.filter(e=>!e.gone)
 if(target&&p.fire<=0)attack(target)
 if(p.echo>0&&(p.echo-=dt)<=0)sweep(230,p.damage+8)
 for(const shot of shots)advanceShot(shot,dt)
 shots=shots.filter(s=>s.life>0)
 if(p.ring&&p.pulse<=0){
  p.pulse=2;burst(p,p.chime?235:155,p.chime?'#ffda79':'#a7fbe0')
  if(p.chime){
   p.hp=Math.min(p.max,p.hp+3)
   for(const o of drops)if(dist(o,p)<450)o.pull=true
  }
  for(let e of foes)if(e.hp>0&&dist(e,p)<(p.chime?235:155))hit(e,p.ring)
 }
 effects=effects.filter(f=>(f.life-=dt)>0)
 foes=foes.filter(e=>e.hp>0)
 if(boss&&boss.hp<=0){end(true);return}
 drops=drops.filter(o=>{
  let d=dist(o,p)
  if(d<22){p.xp+=o.value;return false}
  if(o.pull||d<p.pickup){o.x+=(p.x-o.x)/d*460*dt;o.y+=(p.y-o.y)/d*460*dt}
  return d<2100
 })
 if(p.xp>=p.goal)levelUp()
}
function circle(x,y,r,color,width=0){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2)
 if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke()}else{c.fillStyle=color;c.fill()}
}
function drawUnit(e){
 const hero=e===p,size=hero?76:e.r*3.2
 c.save();c.translate(e.x,e.y)
 c.fillStyle='#07191c66';c.beginPath();c.ellipse(0,size*.38,size*.4,size*.1,0,0,7);c.fill()
 if(hero){
  if(p.evolved){
   for(let j=0;j<7;j++){
    const a=time*2+j*Math.PI*2/7
    circle(Math.sin(a)*46,Math.cos(a)*17+20,3,heroes[chosen].color)
   }
  }
  circle(0,size*.32,30,'#9dffdfaa',2)
  if(p.inv>0)circle(0,0,42,'#c8ffedbb',3)
 }else if(e===boss&&e.charge<.6)circle(0,0,55,'#ff955d',4)
 c.scale(hero?p.face:Math.sign(p.x-e.x)||1,1)
 if(e.hit>0)c.filter='brightness(3)'
 else if(e.kind==='scout')c.filter='hue-rotate(35deg) brightness(1.5)'
 else if(e.kind==='guard'||e===boss)c.filter='hue-rotate(300deg)'
 let bob=hero&&!p.moving?0:Math.sin(time*15+e.x*.02)*2
 c.drawImage(sprites[hero?0:1],-size*.6,-size*.58+bob,size*1.2,size)
 c.restore()
 if(hero||e.hp<e.max){
  let w=hero?64:40
  c.fillStyle='#0c2424';c.fillRect(e.x-w/2-1,e.y-size*.65-1,w+2,6)
  c.fillStyle=hero?'#80efd1':'#ff8a64';c.fillRect(e.x-w/2,e.y-size*.65,w*e.hp/e.max,4)
 }
}
function draw(){
 if(state==='ready'){vista();return}
 c.save();c.translate(W/2-p.x,H/2-p.y);court(p)
 for(const mark of hazards){
  circle(mark.x,mark.y,mark.r,'#e43a273d')
  circle(mark.x,mark.y,mark.r,'#ff8e6b',2)
  circle(mark.x,mark.y,mark.r*(1-mark.life/1.35),'#ffcc7b',3)
 }
 for(const o of drops){
  c.save();c.translate(o.x,o.y+Math.sin(time*4+o.x)*2);c.rotate(.785)
  circle(0,0,13,'#60ffcd22');c.fillStyle='#58dfb3';c.fillRect(-5,-5,10,10)
  c.fillStyle='#dcffed';c.fillRect(-4,-4,5,5);c.restore()
 }
 for(const f of effects){
  c.globalAlpha=f.life/.4
  if(f.damage){
   c.fillStyle='#fff1b7';c.font='bold 18px Georgia'
   c.fillText(f.damage,f.x-7,f.y-68+f.life*90)
   for(let j=0;j<5;j++){
    let a=j*2.5,r=40-f.life*100
    circle(f.x+Math.cos(a)*r,f.y+Math.sin(a)*r,2.5,'#ffe496')
   }
   c.globalAlpha=1;continue
  }
  const radius=(f.r||155)*(1-f.life/.4)
  circle(f.x,f.y,radius,f.color||'#a7fbe0',5)
  circle(f.x,f.y,radius*.91,'#fffacc',1)
  c.globalAlpha=1
 }
 for(const e of foes)drawUnit(e)
 drawUnit(p)
 for(const s of shots){
  c.save();c.translate(s.x,s.y);c.rotate(s.a)
  c.shadowColor=heroes[chosen].color;c.shadowBlur=14;c.fillStyle=chosen===1?'#ff947e':'#ebfff5'
  if(chosen===1){c.rotate(time*14);for(let i=0;i<5;i++){c.rotate(Math.PI*.4);c.beginPath();c.ellipse(7,0,8,3,0,0,7);c.fill()}c.restore();continue}
  c.beginPath();c.moveTo(15,0);c.lineTo(-22,4);c.lineTo(-12,0);c.lineTo(-22,-4);c.fill();c.restore()
 }
 c.restore()
 const g=c.createRadialGradient(W/2,H/2,Math.min(W,H)*.22,W/2,H/2,Math.hypot(W,H)*.54)
 g.addColorStop(0,'#031d1d00');g.addColorStop(1,p.inv>.45?'#9e271caa':'#001419b5')
 c.fillStyle=g;c.fillRect(0,0,W,H)
 leaves(22)
 if(boss){
  c.fillStyle='#162427';c.fillRect(W*.25,15,W*.5,25)
  c.fillStyle='#a33928';c.fillRect(W*.25,15,W*.5*Math.max(0,boss.hp/boss.max),25)
  c.fillStyle='white';c.font='16px Georgia';c.textAlign='center';c.fillText('Summit Master',W/2,33)
 }
 if(stick){
  let f=Math.max(1,Math.hypot(stick.dx,stick.dy)/44)
  circle(stick.x,stick.y,50,'#ffffff77',2);circle(stick.x+stick.dx/f,stick.y+stick.dy/f,19,'#ffffff88')
 }
}
let last=performance.now(),lastHud=0
function frame(now){
 let dt=Math.min(.06,(now-last)/1000);last=now
 while(dt>0&&state==='running'){tick(Math.min(dt,1/60));dt-=1/60}
 draw()
 if(now-lastHud>90){hud();lastHud=now}
 requestAnimationFrame(frame)
}
window.addEventListener("load",()=>{ready();requestAnimationFrame(frame)})
