const heroes=[
 {name:'Lin Yue',weapon:'Jade Sword',art:'Heavenfall',color:'#81ffe1',trait:'Piercing blades cut through two foes. Wind Step recharges 30% faster.',evolution:'Every strike calls down a shower of five blades.'},
 {name:'Mei Lan',weapon:'Silk Fan',art:'Phoenix Bloom',color:'#ffac92',trait:'Three petals spread outward and return. Move 12% faster with 15 less health.',evolution:'Returning petals burst on impact, scorching nearby foes.'},
 {name:'Shen Wu',weapon:'Sun Staff',art:'Solar Wheel',color:'#ffda79',trait:'Sweep every foe within reach. Start with 30 extra health.',evolution:'A second, wider sweep follows each strike.'}
]
const realms=[
 [0,'Initiate','Bamboo Court and two wanderers'],
 [75,'Disciple','Shen Wu and his Sun Staff'],
 [225,'Adept','Ember Pass · faster enemies, +25% Jade'],
 [1200,'Guardian','Moon Shrine · tougher enemies, +50% Jade'],
 [2500,'Master','Start with an extra level of weapon mastery'],
 [4500,'Grandmaster','Begin every run with a Jade Bell']
]
const stages=['Bamboo Court','Ember Pass','Moon Shrine']
let chosen=0,stage=0,noticeUntil=0
const rankIndex=()=>realms.findLastIndex(r=>account.fame>=r[0])
const jadeReward=()=>Math.floor(earned*(1+stage*.25))
function announce(msg){
 $('#notice').textContent=msg;noticeUntil=time+2.3
}
function avatar(i){
 let svg=fighter(false)
 if(!i)return svg
 const staff=i===2
 const item=staff?
 '<path stroke="#673724" stroke-width="12" d="M169 296L316 9"/><path stroke="#f9c360" stroke-width="6" d="M169 296L316 9"/><path stroke="#fff1ac" stroke-width="13" d="M169 296L184 266M301 39L316 9"/>':
 '<path fill="#a63445" stroke="#fbca95" stroke-width="3" d="M263 122L207 29Q291 -13 354 83Z"/>'+Array.from({length:9},(_,j)=>'<path stroke="#ffdaac" stroke-width="2" d="M263 122L'+(211+j*17)+' '+(30-j*8+j*j*1.7)+'"/>').join('')
 svg=svg.slice(0,svg.indexOf('<path fill="#f9f3d9"'))+item+svg.slice(svg.lastIndexOf('<path fill="#cca67e"'))
 if(staff)svg=svg.slice(0,svg.indexOf('<circle cx="169"'))+'<path fill="#d49b58" d="M110 53L183 5 260 53Z"/><path d="M110 53L195 46 260 53 183 60Z"/>'+svg.slice(svg.indexOf('<path fill="#af3224"'))
 else svg=svg.replace('<circle cx="169"', '<path d="M177 38Q144 10 113 68T15 112Q80 162 126 91L183 64"/><circle cx="169"')
 return svg.replaceAll('#204448',staff?'#9e5025':'#773249').replaceAll('#45827b',staff?'#f5bd55':'#ea8695').replaceAll('#af3224',staff?'#552421':'#ecbc87')
}
function selectHero(i){
 chosen=i
 const h=heroes[i]
 $('#portrait').innerHTML=avatar(i)
 $('#name').textContent=h.name
 $('#weapon').textContent=h.weapon
 $('#trait').textContent=h.trait
 $('#recipe').textContent=h.weapon+' → '+h.art+'  ›'
 $('#journey').textContent='Trial '+(stage+1)+' · '+stages[stage]+'  ▾'
 $('#rank').textContent=realms[rankIndex()][1]
 $('#roster').replaceChildren()
 heroes.forEach((hero,index)=>{
  const b=document.createElement('button')
  b.innerHTML=avatar(index);b.title=hero.name;b.setAttribute('aria-label',hero.name)
  b.setAttribute('aria-pressed',i===index)
  b.onclick=()=>index===2&&!rankIndex()?progress():selectHero(index)
  if(index===2&&!rankIndex()){b.style.filter='grayscale(1)';b.title='Unlock at Disciple';b.insertAdjacentHTML('beforeend','<small>75 RENOWN</small>')}
  $('#roster').append(b)
 })
}
function progress(){
 show('Path of cultivation',account.fame+' RENOWN · '+account.wins+' VICTORIES',
 '<p>Gain 1 Renown per enemy defeated and 50 per boss victory. Bank your run to keep it.</p>'+
 realms.map(([n,title,reward])=>'<p class="realm">'+(account.fame>=n?'✓ ':n+' · ')+title+'<span>'+reward+'</span></p>').join(''),[['Back']])
}
$('#rank').onclick=progress
$('#journey').onclick=()=>show('Choose a trial','SURVIVE 3 MINUTES · DEFEAT THE MASTER','',
 [...stages.map((name,i)=>{
  const unlocked=!i||rankIndex()>i
  const info=['Standard waves','15% faster foes · +25% Jade','35% more enemy health · +50% Jade'][i]
  return [name+'<span>'+info+(unlocked?'':' · Unlock at '+realms[i+1][0]+' Renown')+'</span>',unlocked?()=>{stage=i;selectHero(chosen)}:null]
 }),['Back']])
function recipe(){
 const h=heroes[chosen]
 return '<p>'+h.weapon+' '+p.mastery+'/4 + Spirit Seal '+(p.seal?'✓':'0/1')+'</p><p>'+h.art+' · '+h.evolution+'</p><p>Jade Bell '+Math.min(3,p.ring/18)+'/3 + Gathering Mist '+(p.mist?'✓':'0/1')+' → Heaven’s Chime · Pull in qi and heal on every pulse.</p>'
}
$('#recipe').onclick=()=>show('Weapon evolution','CHOOSE MASTERY AND SPIRIT SEAL ON LEVEL-UP',recipe(),[['Back']])
$('#gear').onclick=()=>pauseGame()
$('#begin').onclick=()=>start()
function checkArt(){
 if(p.ring>=54&&p.mist&&!p.chime){
  p.chime=true;announce('Heaven’s Chime awakened!')
  burst(p,260,'#ffda79')
 }
 if(p.mastery===4&&p.seal&&!p.evolved){
  p.evolved=true;announce(heroes[chosen].art+' awakened!')
  burst(p,210,heroes[chosen].color)
 }
}
function burst(pos,r,color){
 effects.push({x:pos.x,y:pos.y,r,color,life:.4})
}
function sweep(radius,damage){
 burst(p,radius,heroes[chosen].color)
 for(const e of foes)if(e.hp>0&&dist(e,p)<radius+e.r)hit(e,damage)
}
function attack(target){
 const angle=Math.atan2(target.y-p.y,target.x-p.x)
 if(chosen===2){
  if(dist(target,p)>154+target.r)return
  sweep(154,p.damage+5+p.count*3)
  if(p.evolved)p.echo=.25
 }else{
  const count=p.count+(chosen===1?2:p.evolved?4:0)
  for(let i=0;i<count;i++){
   const offset=Math.ceil(i/2)*(i%2?1:-1)*(chosen===1?.32:.16)
   shots.push({x:p.x,y:p.y,a:angle+offset,life:1.3,hits:new Set()})
  }
 }
 p.fire=p.rate
}
function advanceShot(s,dt){
 if(chosen===1&&s.life<.84){
  if(!s.back){s.hits.clear();s.back=true}
  s.a=Math.atan2(p.y-s.y,p.x-s.x)
  if(dist(p,s)<14){s.life=0;return}
 }
 s.x+=Math.cos(s.a)*580*dt;s.y+=Math.sin(s.a)*580*dt;s.life-=dt
 for(let e of foes)if(e.hp>0&&!s.hits.has(e)&&dist(e,s)<e.r+10){
  s.hits.add(e);hit(e,p.damage)
  if(chosen===1&&p.evolved&&s.back){
   burst(e,76,'#ff9264')
   for(const other of foes)if(other.hp>0&&dist(e,other)<76)hit(other,Math.ceil(p.damage*.65))
  }
  if(!chosen&&s.hits.size>=p.pierce){s.life=0;break}
 }
}
