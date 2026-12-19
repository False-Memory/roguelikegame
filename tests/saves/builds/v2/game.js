// The run itself: spawning, combat, drops, and drawing.
const modal=$('dialog')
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
const keys=new Set(),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
let chosen=0,stage=0,peril=0,noticeUntil=0
let p,foes,shots,drops,effects,bolts,hazards,nextStorm,nextElite,time,kills,state,spawnIn,boss,stick,run,diff
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const lv=id=>p.arts[id]||0
const tier=()=>1+stage*2+peril
const jadeReward=()=>Math.floor(run.jade*(1+stage*.25+peril*.15)*(1+p.jadeFind)*(p.uniques.has('toad')?1.4:1))

function announce(msg){$('#notice').textContent=msg;noticeUntil=time+2.3}
function toast(html,color='#f6e8c9'){
 const d=document.createElement('div');d.innerHTML=html;d.style.color=color
 $('#feed').prepend(d);setTimeout(()=>d.remove(),3600)
 while($('#feed').children.length>5)$('#feed').lastChild.remove()
}
function ready(){
 p=buildHero(chosen)
 state='ready';time=kills=spawnIn=0;boss=stick=null;nextStorm=25;nextElite=45
 hazards=[];foes=[];shots=[];drops=[];effects=[];bolts=[];keys.clear()
 run={jade:0,elites:0,hits:0,attacks:0,sweeps:0,loot:{items:[],stones:0,shards:heroes.map(()=>0),pages:{}}}
 $('#feed').replaceChildren()
 document.body.classList.add('home');$('#intro').hidden=false;$('#notice').textContent='';selectHero(chosen);hud()
}
function spawn(angle=Math.random()*Math.PI*2,preview=false,type='',elite=false){
 const dx=Math.cos(angle),dy=Math.sin(angle)
 const radius=Math.min(W/2/Math.abs(dx),H/2/Math.abs(dy))
 const d=preview?radius*.75:radius+45,roll=Math.random()
 const kind=type||(time>40&&roll<.16?'guard':time>65&&roll<.27?'archer':time>15&&roll>.74?'scout':'bandit')
 const [baseHp,r,speed,growth]={bandit:[13,18,74,.36],scout:[9,14,166,.32],guard:[45,24,53,.23],archer:[11,16,92,.2],master:[2300,36,106,0]}[kind]
 const hp=Math.ceil((kind==='master'?baseHp:baseHp*(1+time/170))*diff.hp*(elite?8:1))
 const e={kind,elite,x:p.x+dx*d,y:p.y+dy*d,hp,max:hp,r:r*(elite?1.45:1),speed:(speed+time*growth)*(elite?.85:1),
  hit:0,charge:3,slow:0,stun:0,venom:0,venomT:0,orbit:0,shoot:1.5+Math.random()*2}
 if(stage===1)e.speed*=1.15
 foes.push(e);return e
}
function hud(){
 $('#pause').setAttribute('aria-label',state==='ready'?'How to play':'Pause')
 $('#pause').textContent=state==='ready'?'?':'Ⅱ'
 $('#shop').textContent='◆ '+(account.jade+(state==='ready'?0:jadeReward()))+' Jade'
 $('#gear').textContent=(p.evolved?heroes[chosen].art:heroes[chosen].weapon+' '+lv('mastery')+'/'+p.evolveAt+(lv('seal')?' ◆':''))
  +Object.keys(p.evos).map(id=>' + '+evolutions.find(e=>e.id===id).name.split(' ').pop()).join('')
 if(time>noticeUntil)$('#notice').textContent=''
 $('#timer').textContent=clock(time)
 $('#wave').textContent=boss?'FINAL DUEL':state==='ready'?'BAMBOO COURT':'WAVE '+Math.min(6,1+Math.floor(time/30))+' / 6'+(peril?' · TRIBULATION '+peril:'')
 $('#life').textContent='HEALTH  '+Math.ceil(p.hp)+' / '+p.max+(p.lives?'  ♥'.repeat(p.lives):'')
 $('#hp').value=p.hp/p.max;$('#level').textContent='LEVEL '+p.level+' · QI '+p.xp+' / '+p.goal
 $('#xp').value=p.xp/p.goal;$('#score').textContent=kills+' DEFEATED'
 $('#dash').disabled=p.cool>0
 $('#dash').textContent=p.cool>0?'Wind Step · '+p.cool.toFixed(1)+'s':'Wind Step · Space'
}
function show(title,sub,body,options,wide=false){
 keys.clear();stick=null
 modal.classList.toggle('wide',wide)
 $('#kicker').textContent=sub;$('h2').textContent=title
 const content=$('#content');content.replaceChildren()
 if(typeof body==='string')content.innerHTML=body;else if(body)content.append(...[].concat(body))
 for(const [label,fn,cls] of options){
  const b=document.createElement('button');b.innerHTML=label;b.disabled=fn===null
  if(cls)b.className=cls
  b.onclick=()=>{modal.close();fn?.()};content.append(b)
 }
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
modal.oncancel=e=>{e.preventDefault();if(state==='paused')resume();else if(state==='ready')modal.close()}

function resume(){state='running';modal.close()}
function pauseGame(){
 if(state!=='running')return
 state='paused'
 show('Journey paused','◆ '+jadeReward()+' JADE · '+run.loot.items.length+' ITEMS FOUND',recipe()+lootLine()+
  '<p>Move with WASD, arrows or drag. Space dashes through enemies. Attacks are automatic. Avoid red circles and archer arrows. Golden elites drop treasure chests. Defeat the master after 3 minutes.</p>',
  [['Resume',resume],['End run and bank rewards',()=>end()]])
}
function lootLine(){
 const l=run.loot,sh=l.shards.reduce((a,b)=>a+b,0),pg=Object.values(l.pages).reduce((a,b)=>a+b,0)
 return '<p class="lootline">'+l.items.length+' equipment · '+l.stones+' Spirit Stones · '+sh+' hero shards · '+pg+' manual pages</p>'
}
function recipe(){
 const h=heroes[chosen],need=(o)=>Object.entries(o).map(([k,n])=>arts[k].name+' '+Math.min(lv(k),n)+'/'+n).join(' + ')
 let out='<p class="recipe'+(p.evolved?' done':'')+'">'+h.weapon+' '+Math.min(lv('mastery'),p.evolveAt)+'/'+p.evolveAt+' + Spirit Seal '+lv('seal')+'/1 → <b>'+h.art+'</b><span>'+h.evolution+'</span></p>'
 for(const ev of evolutions){
  if(Object.keys(ev.need).some(k=>arts[k].manual&&!learned(k)))continue
  out+='<p class="recipe'+(p.evos[ev.id]?' done':'')+'">'+need(ev.need)+' → <b>'+ev.name+'</b><span>'+ev.desc+'</span></p>'
 }
 return out
}

// Arts offered on level-up and from chests.
function artPool(){
 return Object.keys(arts).filter(id=>{
  const a=arts[id]
  if(id==='mastery'||id==='seal'||lv(id)>=a.max)return false
  if(a.manual&&!learned(id))return false
  if(a.only!==undefined&&a.only!==chosen)return false
  if(a.not===chosen)return false
  if(id==='thunder'&&p.rate<=.13)return false
  return true
 })
}
function offerArts(title,sub){
 state='choosing'
 const pool=artPool(),options=[]
 if(lv('mastery')<4)options.push('mastery')
 if(!lv('seal')&&lv('mastery')>=2)options.push('seal')
 for(const ev of evolutions){
  const miss=Object.keys(ev.need).filter(k=>lv(k)<ev.need[k])
  if(miss.length===1&&ev.need[miss[0]]===1&&pool.includes(miss[0])&&options.length<3&&!options.includes(miss[0]))options.push(miss[0])
 }
 const rest=pool.filter(id=>!options.includes(id))
 while(options.length<3&&rest.length)options.push(rest.splice(Math.floor(Math.random()*rest.length),1)[0])
 const buttons=options.map(id=>{
  const a=arts[id],next=lv(id)+1
  return [a.name+' '+next+'/'+a.max+(a.manual?' <i>manual</i>':'')+'<span>'+a.desc+'</span>',()=>{
   p.arts[id]=next;a.fx(p);checkEvolutions();resume()
  }]
 })
 if(!buttons.length)buttons.push(['Ginseng Root<span>Restore 30 health and gain 3 Jade</span>',()=>{heal(30);run.jade+=3;resume()}])
 if(p.rerolls>0&&options.length)buttons.push(['↻ Reroll choices · '+p.rerolls+' left',()=>{p.rerolls--;offerArts(title,sub)},'minor'])
 show(title,sub,recipe(),buttons)
}
function levelUp(){
 p.xp-=p.goal;p.goal+=5;p.level++
 offerArts('Choose an art','LEVEL '+p.level+' · THIS RUN ONLY')
}
function checkEvolutions(){
 if(!p.evolved&&lv('mastery')>=p.evolveAt&&lv('seal')){
  p.evolved=true;if(p.stars>=5)p.dmgMul*=1.25
  announce(heroes[chosen].art+' awakened!');burst(p,210,heroes[chosen].color)
 }
 for(const ev of evolutions)if(!p.evos[ev.id]&&Object.entries(ev.need).every(([k,n])=>lv(k)>=n)){
  p.evos[ev.id]=true;announce(ev.name+' awakened!');burst(p,260,'#ffda79')
 }
}

function start(){
 if(state!=='ready'||!isUnlocked(chosen))return
 document.body.classList.remove('home')
 diff={hp:(stage===2?1.35:1)*(1+.25*peril),dmg:1+.12*peril}
 makeCourt(stage)
 sprites[0]=sprite(avatar(chosen))
 p=buildHero(chosen)
 resize()
 for(const angle of [-.48,0,.48]){spawn(angle,true);spawn(Math.PI+angle,true)}
 state='running';$('#intro').hidden=true;canvas.parentElement.scrollTop=0
 announce('Move · WASD or drag    /    Dash · Space')
 hud()
}
function dash(){
 if(state!=='running'||p.cool>0)return
 p.dash=.17;p.inv=.32;p.cool=p.dashCd
 if(p.uniques.has('cloud'))sweep(150,p.damage*1.5,false,'#bfe4ff')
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

// Combat
function burst(pos,r,color){effects.push({x:pos.x,y:pos.y,r,color,life:.4})}
function float(x,y,text,color){effects.push({x,y,text,color,life:1.3})}
function heal(n){p.hp=Math.min(p.max,p.hp+n)}
function hit(e,n,proc=true){
 if(e.hp<=0)return
 const crit=Math.random()<Math.min(.75,p.crit)
 n=Math.max(1,Math.round(n*p.dmgMul*(crit?p.critDmg:1)))
 e.hp-=n;e.hit=.11;effects.push({x:e.x,y:e.y,life:.32,damage:n,crit})
 if(crit&&chosen===3&&p.stars>=3){e.venom=n*.3;e.venomT=2}
 if(proc&&p.uniques.has('dragon')&&++run.hits%8===0)lightning(3,p.damage*2)
 if(e.hp<=0)kill(e,crit)
}
function kill(e,crit){
 if(e.dead)return
 e.dead=true;kills++
 if(kills%4===1||e.kind==='guard')run.jade++
 if(e===boss)return
 drops.push({x:e.x,y:e.y,value:e.kind==='guard'?3:1})
 if(e.elite){
  run.elites++;run.jade+=6
  drops.push({x:e.x+18,y:e.y-10,type:'chest'})
  burst(e,120,'#ffd27a')
 }else{
  const r=Math.random()
  if(r<.014*(1+p.luck))drops.push({x:e.x+12,y:e.y,type:'stone'})
  else if(r>.994)drops.push({x:e.x+12,y:e.y,type:pick(['bun','bun','vortex','bomb'])})
 }
 if(p.lotus&&Math.random()<p.lotus)heal(2)
 if(p.uniques.has('ember')&&Math.random()<.15){
  burst(e,80,'#ff8a4a')
  for(const o of foes)if(o!==e&&dist(o,e)<80+o.r)hit(o,p.damage*.8,false)
 }
 if(crit&&p.ghost)p.cool-=.3
}
function lightning(n,dmg){
 const near=foes.filter(e=>e.hp>0&&dist(e,p)<520).sort(()=>Math.random()-.5).slice(0,n)
 for(const e of near){effects.push({x:e.x,y:e.y,bolt:true,life:.25});hit(e,dmg,false)}
}
function sweep(radius,damage,stun=false,color=heroes[chosen].color){
 burst(p,radius,color)
 let landed=false
 for(const e of foes)if(e.hp>0&&dist(e,p)<radius+e.r){landed=true;if(stun)e.stun=.8;hit(e,damage)}
 if(landed&&p.sweepHeal)heal(p.sweepHeal)
}
function attack(target){
 const angle=Math.atan2(target.y-p.y,target.x-p.x)
 if(chosen===2){
  if(dist(target,p)>p.reach+target.r)return
  run.sweeps++
  sweep(p.reach,p.damage+5+p.count*3,p.stars>=3&&run.sweeps%3===0)
  if(p.evolved)p.echo=.25
 }else if(chosen===3){
  if(dist(target,p)>360)return
  const count=p.count+1+(p.evolved?3:0)
  for(let i=0;i<count;i++){
   const offset=Math.ceil(i/2)*(i%2?1:-1)*.14
   shots.push({kind:'dagger',x:p.x,y:p.y,a:angle+offset,life:.55,hits:new Set(),bounce:p.evolved?1:0})
  }
 }else{
  const count=p.count+(chosen===1?2:p.evolved?4:0)
  for(let i=0;i<count;i++){
   const offset=Math.ceil(i/2)*(i%2?1:-1)*(chosen===1?.32:.16)
   shots.push({kind:'main',x:p.x,y:p.y,a:angle+offset,life:1.3,hits:new Set()})
  }
  if(chosen===0&&p.stars>=3&&++run.attacks%4===0)
   for(let j=0;j<8;j++)shots.push({kind:'ring',x:p.x,y:p.y,a:j*Math.PI/4,life:.9,hits:new Set()})
 }
 p.fire=p.rate
}
function advanceShot(s,dt){
 if(chosen===1&&s.kind==='main'&&s.life<.84){
  if(!s.back){s.hits.clear();s.back=true}
  s.a=Math.atan2(p.y-s.y,p.x-s.x)
  if(dist(p,s)<14){s.life=0;return}
 }
 const speed=s.kind==='dagger'||s.kind==='knife'?680:580
 s.x+=Math.cos(s.a)*speed*dt;s.y+=Math.sin(s.a)*speed*dt;s.life-=dt
 for(const e of foes)if(e.hp>0&&!s.hits.has(e)&&dist(e,s)<e.r+10){
  s.hits.add(e)
  if(s.kind==='knife'){hit(e,p.damage*.7);s.life=0;break}
  if(s.kind==='dagger'){
   hit(e,p.damage*.6)
   const next=s.bounce>0&&foes.filter(o=>o.hp>0&&!s.hits.has(o)&&dist(o,s)<260).sort((a,b)=>dist(a,s)-dist(b,s))[0]
   if(next){s.bounce--;s.a=Math.atan2(next.y-s.y,next.x-s.x);s.life=.45}else s.life=0
   break
  }
  hit(e,p.damage*(s.back&&p.returnBonus||1))
  if(chosen===1&&p.stars>=3)e.slow=1.5
  if(chosen===1&&p.evolved&&s.back){
   burst(e,76,'#ff9264')
   for(const other of foes)if(other.hp>0&&dist(e,other)<76)hit(other,Math.ceil(p.damage*.65))
  }
  if(!chosen&&s.hits.size>=p.pierce){s.life=0;break}
 }
}
function hurt(n){
 if(p.inv>0)return
 if(p.ward){p.ward=false;p.wardT=p.wardCd;p.inv=.4;burst(p,70,'#9fe7ff');return}
 n=Math.max(1,Math.round(n*diff.dmg*(1-Math.min(60,p.armor)/100)))
 p.hp=Math.max(0,p.hp-n);p.inv=.62
 if(!p.hp&&p.lives>0){
  p.lives--;p.hp=Math.round(p.max*.5);p.inv=2
  announce('Second Wind!');burst(p,320,'#ffd27a')
  for(const e of foes)if(dist(e,p)<320)hit(e,p.damage*3,false)
 }
}
function collect(o){
 switch(o.type){
  case 'stone':{
   const n=(1+Math.floor(stage/2+peril/3))*(p.uniques.has('toad')?2:1)
   run.loot.stones+=n;float(o.x,o.y,'+'+n+' ◈','#bfe4ff');break}
  case 'bun':heal(30);float(o.x,o.y,'+30 health','#ff9a8a');break
  case 'vortex':for(const q of drops)if(!q.type)q.pull=true;burst(p,400,'#7ffed6');break
  case 'bomb':
   burst(p,Math.max(W,H)*.6,'#ff6b4a')
   for(const e of foes)if(Math.abs(e.x-p.x)<W/2&&Math.abs(e.y-p.y)<H/2)hit(e,40+p.damage*2,false)
   break
  case 'chest':openChest(o);break
  default:
   p.xp+=o.value
   if(p.uniques.has('moon')&&Math.random()<.1)heal(2)
 }
}
function openChest(o){
 const item=makeItem(tier(),p.luck,1)
 run.loot.items.push(item)
 const r=rarities[item.rarity]
 toast('<b>'+item.name+'</b> · '+r[0],r[1])
 const n=1+Math.floor(Math.random()*2+peril/4)
 const who=Math.random()<.6?chosen:randomShardHero()
 run.loot.shards[who]+=n;toast('+'+n+' '+heroes[who].name+' shards',heroes[who].color)
 if(Math.random()<.35){
  const page=nextPage(run.loot.pages)
  if(page){run.loot.pages[page]=(run.loot.pages[page]||0)+1;toast('Manual page · '+arts[page].name,'#f4d48f')}
 }
 burst(o,160,'#ffd27a')
 offerArts('Treasure chest','A FREE ART FROM THE ELITE’S HOARD')
}
function bossLoot(){
 const minimum=peril>=6?3:2
 for(let i=0;i<2+(peril>=3);i++){
  const item=makeItem(tier()+1,p.luck,minimum);run.loot.items.push(item)
 }
 run.loot.shards[chosen]+=5+peril;run.loot.stones+=20+peril*5
 const page=nextPage(run.loot.pages)
 if(page)run.loot.pages[page]=(run.loot.pages[page]||0)+1
}

function tick(dt){
 time+=dt;spawnIn-=dt
 if(time>=180&&!boss){nextStorm=time+1;boss=spawn(0,false,'master');announce('The Summit Master approaches')}
 if(time>=nextElite&&!boss){
  nextElite+=Math.max(24,40-peril*2)
  spawn(undefined,false,time>90?'guard':'bandit',true);announce('An elite foe appears')
 }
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
  if(dist(mark,p)<mark.r)hurt(15)
  return false
 })
 if(!p.hp){end();return}
 if(spawnIn<=0){
  spawnIn=Math.max(.16,.85-time*.0045)/(1+peril*.05)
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
 for(const k of ['inv','dash','cool','fire','pulse','knifeT','palmT'])p[k]-=dt
 if(p.regen){p.regenAcc+=p.regen*dt;if(p.regenAcc>=1){heal(1);p.regenAcc--}}
 if(p.wardCd&&!p.ward&&(p.wardT-=dt)<=0)p.ward=true
 let target,nearest=Infinity
 for(const e of foes){
  const d=dist(e,p)||.01
  if(d>Math.hypot(W,H)*.8+160&&e!==boss&&!e.elite){e.gone=true;continue}
  e.hit-=dt;e.slow-=dt;e.stun-=dt
  if(e.venomT>0){
   e.venomT-=dt;e.hp-=e.venom*dt
   if(e.hp<=0)kill(e,false)
  }
  if(e===boss){
   e.speed=(d>Math.min(W,H)*.47?p.speed+85:106)*(stage===1?1.15:1)
   e.charge-=dt
   if(e.charge<=0){e.charge=3;e.vx=(p.x-e.x)/d;e.vy=(p.y-e.y)/d}
  }
  const pace=e.stun>0?0:e.slow>0?.65:1
  if(e===boss&&e.charge>2.55&&e.vx!==undefined){e.x+=e.vx*520*dt;e.y+=e.vy*520*dt}
  else if(e.kind==='archer'){
   // Archers keep their distance and loose arrows.
   const dir=d>340?1:d<250?-.7:0
   e.x+=(p.x-e.x)/d*e.speed*dir*pace*dt;e.y+=(p.y-e.y)/d*e.speed*dir*pace*dt
   if(pace&&(e.shoot-=dt)<=0&&d<560){
    e.shoot=2.6
    bolts.push({x:e.x,y:e.y,vx:(p.x-e.x)/d*310,vy:(p.y-e.y)/d*310,life:2.2,dmg:e.elite?14:8})
   }
  }else{
   e.x+=(p.x-e.x)/d*e.speed*pace*dt;e.y+=(p.y-e.y)/d*e.speed*pace*dt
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
  if(e.hp>0&&d<nearest){nearest=d;target=e}
  if(d<e.r+14&&e.stun<=0)hurt((e===boss?24:e.kind==='guard'?16:10)*(e.elite?1.5:1))
 }
 if(!p.hp){end();return}
 foes=foes.filter(e=>!e.gone)
 bolts=bolts.filter(b=>{
  b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt
  if(dist(b,p)<16){hurt(b.dmg);return false}
  return b.life>0
 })
 if(target&&p.fire<=0)attack(target)
 if(p.echo>0&&(p.echo-=dt)<=0)sweep(p.reach*1.5,p.damage+8)
 if(p.knives&&p.knifeT<=0){
  p.knifeT=1
  const near=foes.filter(e=>e.hp>0&&dist(e,p)<480)
  for(let i=0;i<p.knives&&near.length;i++){
   const e=pick(near);shots.push({kind:'knife',x:p.x,y:p.y,a:Math.atan2(e.y-p.y,e.x-p.x),life:.8,hits:new Set()})
  }
 }
 if(p.palm&&p.palmT<=0){p.palmT=p.evos.storm?1.5:3;lightning(p.palm+1+(p.evos.storm?3:0),p.damage*2)}
 if(p.evos.swarm)for(let j=0;j<4;j++){
  const a=time*3.2+j*Math.PI/2,o={x:p.x+Math.cos(a)*88,y:p.y+Math.sin(a)*88}
  for(const e of foes)if(e.hp>0&&e.orbit<time&&dist(e,o)<e.r+14){e.orbit=time+.35;hit(e,p.damage*.8)}
 }
 for(const shot of shots)advanceShot(shot,dt)
 shots=shots.filter(s=>s.life>0)
 if(p.ring&&p.pulse<=0){
  const chime=p.evos.chime,r=chime?235:155
  p.pulse=2;burst(p,r,chime?'#ffda79':'#a7fbe0')
  if(chime){heal(3);for(const o of drops)if(!o.type&&dist(o,p)<450)o.pull=true}
  for(const e of foes)if(e.hp>0&&dist(e,p)<r)hit(e,p.ring)
 }
 effects=effects.filter(f=>(f.life-=dt)>0)
 foes=foes.filter(e=>e.hp>0)
 if(boss&&boss.hp<=0){end(true);return}
 drops=drops.filter(o=>{
  const d=dist(o,p)
  if(d<24){collect(o);return false}
  if(o.pull||d<p.pickup){o.x+=(p.x-o.x)/d*460*dt;o.y+=(p.y-o.y)/d*460*dt}
  return d<2100||o.type
 })
 if(state==='running'&&p.xp>=p.goal)levelUp()
}

function end(won=false){
 if(!['running','paused','choosing'].includes(state))return
 state='over'
 if(won){run.jade+=40;account.wins++;account.totals.bosses++;bossLoot()}
 const oldRank=rankIndex(),fame=kills+(won?50:0)+run.elites*5
 account.fame+=fame
 const jade=jadeReward();account.jade+=jade
 account.best=Math.max(account.best,Math.floor(time))
 const h=account.heroes[chosen],oldLevel=h.level
 const xp=Math.floor((time*1.2+kills*.3+(won?150:0))*(1+.1*peril))
 gainHeroXp(chosen,xp)
 let unlockedPeril=false
 if(won&&peril>=account.peril[stage]&&peril<10){account.peril[stage]=peril+1;unlockedPeril=true}
 const l=run.loot,salvaged=l.items.filter(it=>!storeItem(it))
 account.stones+=l.stones
 l.shards.forEach((n,i)=>account.heroes[i].shards+=n)
 const learnedNow=[]
 for(const [id,n] of Object.entries(l.pages)){
  const was=learned(id);account.pages[id]=(account.pages[id]||0)+n
  if(!was&&learned(id))learnedNow.push(arts[id].name)
 }
 track('kills',kills);track('elites',run.elites);track('seconds',time);track('items',l.items.length);track('level',p.level)
 if(won)track('wins',1)
 Object.assign(account.totals,{runs:account.totals.runs+1,kills:account.totals.kills+kills,elites:account.totals.elites+run.elites,items:account.totals.items+l.items.length})
 save()
 const lines=[
  (won?'Summit Master defeated!':'Journey ended')+' · '+clock(time)+' · '+kills+' defeated · '+run.elites+' elites',
  '+'+jade+' Jade · +'+fame+' Renown · +'+l.stones+' Spirit Stones',
  heroes[chosen].name+' +'+xp+' XP'+(h.level>oldLevel?' · <b>Level '+h.level+'!</b>':'')+(h.level>=levelCap(h)?' · Level cap reached, ascend to grow':'')
 ]
 l.shards.forEach((n,i)=>n&&lines.push('+'+n+' '+heroes[i].name+' shards'))
 for(const [id,n] of Object.entries(l.pages))lines.push('+'+n+' '+arts[id].name+' page'+(n>1?'s':'')+' · '+Math.min(pagesPerManual,account.pages[id])+'/'+pagesPerManual)
 for(const name of learnedNow)lines.push('<b>Manual learned · '+name+'</b> now appears in level-ups')
 if(unlockedPeril)lines.push('<b>Tribulation '+(peril+1)+' unlocked</b> for '+stages[stage])
 if(rankIndex()>oldRank)lines.push('<b>New rank · '+realms[rankIndex()][1]+'</b> — '+realms[rankIndex()][2])
 if(salvaged.length)lines.push('Bag full · '+salvaged.length+' items salvaged into Spirit Stones')
 const body=document.createElement('div')
 body.innerHTML=lines.map(t=>'<p>'+t+'</p>').join('')
 if(l.items.length){
  const grid=document.createElement('div');grid.className='grid'
  for(const it of l.items)grid.append(itemTile(it,null))
  body.append(grid)
 }
 show(won?'Victory':'Run complete','RESULTS · REWARDS BANKED',body,[
  ['Equipment',()=>{ready();openArmory()}],
  ['Hero · '+heroes[chosen].name,()=>{ready();openHero()}],
  ['Cultivation hall',()=>{ready();shop()}],
  ['Return to courtyard',ready]],true)
}

// Drawing
function circle(x,y,r,color,width=0){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2)
 if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke()}else{c.fillStyle=color;c.fill()}
}
function drawUnit(e){
 const hero=e===p,size=hero?76:e.r*3.2
 c.save();c.translate(e.x,e.y)
 c.fillStyle='#07191c66';c.beginPath();c.ellipse(0,size*.38,size*.4,size*.1,0,0,7);c.fill()
 if(hero){
  if(p.evolved)for(let j=0;j<7;j++){
   const a=time*2+j*Math.PI*2/7
   circle(Math.sin(a)*46,Math.cos(a)*17+20,3,heroes[chosen].color)
  }
  circle(0,size*.32,30,'#9dffdfaa',2)
  if(p.ward)circle(0,0,46,'#9fe7ffaa',2)
  if(p.inv>0)circle(0,0,42,'#c8ffedbb',3)
 }else{
  if(e.elite){
   const g=c.createRadialGradient(0,0,4,0,0,size*.75)
   g.addColorStop(0,'#ffd27a88');g.addColorStop(1,'#ffd27a00')
   c.fillStyle=g;c.fillRect(-size,-size,size*2,size*2)
  }
  if(e===boss&&e.charge<.6)circle(0,0,55,'#ff955d',4)
  if(e.stun>0)for(let j=0;j<3;j++)circle(Math.cos(time*6+j*2.1)*14,-size*.55+Math.sin(time*6+j*2.1)*4,3,'#fff1a0')
 }
 c.scale(hero?p.face:Math.sign(p.x-e.x)||1,1)
 if(e.hit>0)c.filter='brightness(3)'
 else if(e.elite)c.filter='sepia(1) saturate(3) brightness(1.15)'
 else if(e.venomT>0)c.filter='hue-rotate(90deg) saturate(2)'
 else if(e.kind==='scout')c.filter='hue-rotate(35deg) brightness(1.5)'
 else if(e.kind==='archer')c.filter='hue-rotate(140deg) brightness(1.1)'
 else if(e.kind==='guard'||e===boss)c.filter='hue-rotate(300deg)'
 const bob=hero&&!p.moving?0:Math.sin(time*15+e.x*.02)*2
 c.drawImage(sprites[hero?0:1],-size*.6,-size*.58+bob,size*1.2,size)
 c.filter='none'
 if(e.kind==='archer'){
  c.strokeStyle='#d9b27a';c.lineWidth=3;c.beginPath();c.arc(size*.35,0,size*.32,-1.2,1.2);c.stroke()
  c.strokeStyle='#f3e6c8';c.lineWidth=1;c.beginPath();c.moveTo(size*.47,-size*.3);c.lineTo(size*.47,size*.3);c.stroke()
 }
 c.restore()
 if(hero||e.hp<e.max||e.elite){
  const w=hero?64:e.elite?70:40
  c.fillStyle='#0c2424';c.fillRect(e.x-w/2-1,e.y-size*.65-1,w+2,6)
  c.fillStyle=hero?'#80efd1':e.elite?'#ffc65a':'#ff8a64';c.fillRect(e.x-w/2,e.y-size*.65,w*Math.max(0,e.hp)/e.max,4)
 }
}
function drawDrop(o){
 c.save();c.translate(o.x,o.y+Math.sin(time*4+o.x)*2)
 switch(o.type){
  case 'chest':{
   const glow=c.createRadialGradient(0,0,4,0,0,44+Math.sin(time*5)*6)
   glow.addColorStop(0,'#ffd27a99');glow.addColorStop(1,'#ffd27a00')
   c.fillStyle=glow;c.fillRect(-50,-50,100,100)
   c.fillStyle='#5b2c1c';c.fillRect(-16,-10,32,22)
   c.fillStyle='#8a4526';c.fillRect(-16,-16,32,9)
   c.fillStyle='#e8bf62';c.fillRect(-16,-8,32,3);c.fillRect(-3,-9,6,9);c.fillRect(-17,-16,3,28);c.fillRect(14,-16,3,28)
   break}
  case 'stone':
   c.rotate(.785);circle(0,0,12,'#9fd8ff2a')
   c.fillStyle='#8fc8ff';c.fillRect(-6,-6,12,12);c.fillStyle='#eaf6ff';c.fillRect(-5,-5,5,5);break
  case 'bun':
   circle(0,0,15,'#fff3d322');circle(0,2,10,'#f4ead4');circle(0,0,9,'#fff8ea')
   c.strokeStyle='#d8c19c';c.lineWidth=1.5;c.beginPath();c.arc(0,-3,4,0,Math.PI);c.stroke();break
  case 'vortex':
   for(let j=0;j<3;j++)circle(0,0,5+j*4,'#7ffed6',2)
   circle(Math.cos(time*6)*9,Math.sin(time*6)*9,3,'#e2fff4');break
  case 'bomb':
   c.rotate(Math.sin(time*3)*.15)
   c.fillStyle='#c33a2a';c.fillRect(-9,-13,18,26);c.fillStyle='#f6d27e';c.fillRect(-7,-11,14,22)
   c.fillStyle='#8a1c12';c.font='bold 14px serif';c.textAlign='center';c.fillText('雷',0,5);break
  default:
   c.rotate(.785);circle(0,0,13,'#60ffcd22');c.fillStyle='#58dfb3';c.fillRect(-5,-5,10,10)
   c.fillStyle='#dcffed';c.fillRect(-4,-4,5,5)
 }
 c.restore()
}
function draw(){
 if(state==='ready'){vista();return}
 c.save();c.translate(W/2-p.x,H/2-p.y);court(p)
 for(const mark of hazards){
  circle(mark.x,mark.y,mark.r,'#e43a273d')
  circle(mark.x,mark.y,mark.r,'#ff8e6b',2)
  circle(mark.x,mark.y,mark.r*(1-mark.life/1.35),'#ffcc7b',3)
 }
 for(const o of drops)drawDrop(o)
 c.textAlign='left'
 for(const f of effects){
  c.globalAlpha=Math.min(1,f.life/.4)
  if(f.damage){
   c.fillStyle=f.crit?'#ffb14a':'#fff1b7';c.font=(f.crit?'bold 24px':'bold 18px')+' Georgia'
   c.fillText(f.damage+(f.crit?'!':''),f.x-7,f.y-68+f.life*90)
   for(let j=0;j<5;j++){
    const a=j*2.5,r=40-f.life*100
    circle(f.x+Math.cos(a)*r,f.y+Math.sin(a)*r,2.5,'#ffe496')
   }
  }else if(f.text){
   c.fillStyle=f.color;c.font='bold 17px Georgia';c.textAlign='center'
   c.fillText(f.text,f.x,f.y-40-(1.3-f.life)*40);c.textAlign='left'
  }else if(f.bolt){
   c.strokeStyle='#d6ecff';c.lineWidth=3;c.shadowColor='#8fc8ff';c.shadowBlur=16
   c.beginPath();c.moveTo(f.x+20,f.y-420)
   for(let j=1;j<=6;j++)c.lineTo(f.x+(j<6?Math.sin(j*7+f.x)*22:0),f.y-420+j*70)
   c.stroke();c.shadowBlur=0
  }else{
   const radius=(f.r||155)*(1-f.life/.4)
   circle(f.x,f.y,radius,f.color||'#a7fbe0',5)
   circle(f.x,f.y,radius*.91,'#fffacc',1)
  }
  c.globalAlpha=1
 }
 for(const e of foes)drawUnit(e)
 drawUnit(p)
 if(p.evos.swarm)for(let j=0;j<4;j++){
  const a=time*3.2+j*Math.PI/2
  c.save();c.translate(p.x+Math.cos(a)*88,p.y+Math.sin(a)*88);c.rotate(a+Math.PI/2)
  c.shadowColor='#c7a6ff';c.shadowBlur=12;c.fillStyle='#ecdfff'
  c.beginPath();c.moveTo(14,0);c.lineTo(-10,4);c.lineTo(-10,-4);c.fill();c.restore()
 }
 for(const b of bolts){
  c.save();c.translate(b.x,b.y);c.rotate(Math.atan2(b.vy,b.vx))
  c.strokeStyle='#ffd6a0';c.lineWidth=2;c.beginPath();c.moveTo(-14,0);c.lineTo(8,0);c.stroke()
  c.fillStyle='#ff7a4e';c.beginPath();c.moveTo(12,0);c.lineTo(5,-4);c.lineTo(5,4);c.fill();c.restore()
 }
 for(const s of shots){
  c.save();c.translate(s.x,s.y);c.rotate(s.a)
  c.shadowColor=s.kind==='knife'?'#d8d2e6':heroes[chosen].color;c.shadowBlur=14
  if(chosen===1&&s.kind==='main'){
   c.fillStyle='#ff947e';c.rotate(time*14)
   for(let i=0;i<5;i++){c.rotate(Math.PI*.4);c.beginPath();c.ellipse(7,0,8,3,0,0,7);c.fill()}
  }else if(s.kind==='dagger'||s.kind==='knife'){
   c.fillStyle=s.kind==='knife'?'#f1f1f6':'#e6dbff'
   c.beginPath();c.moveTo(12,0);c.lineTo(-6,3);c.lineTo(-6,-3);c.fill()
   c.fillStyle='#c09351';c.fillRect(-11,-1.5,5,3)
  }else{
   c.fillStyle='#ebfff5';c.beginPath();c.moveTo(15,0);c.lineTo(-22,4);c.lineTo(-12,0);c.lineTo(-22,-4);c.fill()
  }
  c.restore()
 }
 c.restore()
 const g=c.createRadialGradient(W/2,H/2,Math.min(W,H)*.22,W/2,H/2,Math.hypot(W,H)*.54)
 g.addColorStop(0,'#031d1d00');g.addColorStop(1,p.inv>.45?'#9e271caa':'#001419b5')
 c.fillStyle=g;c.fillRect(0,0,W,H)
 leaves(22)
 if(boss){
  c.fillStyle='#162427';c.fillRect(W*.25,15,W*.5,25)
  c.fillStyle='#a33928';c.fillRect(W*.25,15,W*.5*Math.max(0,boss.hp/boss.max),25)
  c.fillStyle='white';c.font='16px Georgia';c.textAlign='center';c.fillText('Summit Master',W/2,33);c.textAlign='left'
 }
 if(stick){
  const f=Math.max(1,Math.hypot(stick.dx,stick.dy)/44)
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
window.addEventListener('load',()=>{ready();requestAnimationFrame(frame)})
