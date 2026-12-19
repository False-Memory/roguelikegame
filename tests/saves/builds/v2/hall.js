// The courtyard lobby and every between-run menu.
function avatar(i){
 let svg=fighter(false)
 if(!i)return svg
 const item=[null,
  '<path fill="#a63445" stroke="#fbca95" stroke-width="3" d="M263 122L207 29Q291 -13 354 83Z"/>'+Array.from({length:9},(_,j)=>'<path stroke="#ffdaac" stroke-width="2" d="M263 122L'+(211+j*17)+' '+(30-j*8+j*j*1.7)+'"/>').join(''),
  '<path stroke="#673724" stroke-width="12" d="M169 296L316 9"/><path stroke="#f9c360" stroke-width="6" d="M169 296L316 9"/><path stroke="#fff1ac" stroke-width="13" d="M169 296L184 266M301 39L316 9"/>',
  '<path fill="#e6e3f2" stroke="#2d2440" stroke-width="2" d="M262 116L318 66 313 79 268 124Z"/><path stroke="#c09351" stroke-width="6" d="M253 110L271 129"/>'+
  '<path fill="#e6e3f2" stroke="#2d2440" stroke-width="2" d="M70 166L20 214 31 216 77 173Z"/><path stroke="#c09351" stroke-width="6" d="M62 158L84 178"/>'][i]
 svg=svg.slice(0,svg.indexOf('<path fill="#f9f3d9"'))+item+svg.slice(svg.lastIndexOf('<path fill="#cca67e"'))
 const palette=[null,['#773249','#ea8695','#ecbc87'],['#9e5025','#f5bd55','#552421'],['#2b2340','#7a62a8','#d8d2e6']][i]
 if(i===2)svg=svg.slice(0,svg.indexOf('<circle cx="169"'))+'<path fill="#d49b58" d="M110 53L183 5 260 53Z"/><path d="M110 53L195 46 260 53 183 60Z"/>'+svg.slice(svg.indexOf('<path fill="#af3224"'))
 else svg=svg.replace('<circle cx="169"','<path d="M177 38Q144 10 113 68T15 112Q80 162 126 91L183 64"/><circle cx="169"')
 if(i===3)svg=svg.replace('</svg>','<path fill="#3a2d4f" d="M195 61L216 62 219 66 211 68 211 72 193 66Z"/></svg>')
 return svg.replaceAll('#204448',palette[0]).replaceAll('#45827b',palette[1]).replaceAll('#af3224',palette[2])
}
const starText=n=>'★'.repeat(n)+'<i>'+'★'.repeat(5-n)+'</i>'
function lockReason(i){
 if(isUnlocked(i))return ''
 return i===2?'Reach Disciple rank (75 Renown)':'Recruit with '+recruitCost+' shards · '+account.heroes[i].shards+'/'+recruitCost
}
function selectHero(i){
 chosen=i
 if(state==='ready')p=buildHero(i)
 const h=heroes[i],acc=account.heroes[i],open=isUnlocked(i)
 $('#portrait').innerHTML=avatar(i)
 $('#portrait').classList.toggle('locked',!open)
 $('#name').textContent=h.name
 $('#stars').innerHTML=starText(acc.stars)
 $('#herolevel').textContent='LEVEL '+acc.level+' / '+levelCap(acc)+' · POWER '+power(p)
 $('#heroxp').value=acc.level>=levelCap(acc)?1:acc.xp/xpNeed(acc.level)
 $('#weapon').textContent=h.weapon
 $('#trait').textContent=h.trait
 $('#journey').textContent='Trial '+(stage+1)+' · '+stages[stage]+(peril?' · Tribulation '+peril:'')+'  ▾'
 const canRecruit=i===3&&!open&&acc.shards>=recruitCost
 $('#begin').innerHTML=open?'Enter the courtyard &nbsp; →':canRecruit?'Recruit '+h.name+' · '+recruitCost+' shards':'🔒 '+lockReason(i)
 $('#begin').disabled=!open&&!canRecruit
 $('#rank').textContent=realms[rankIndex()][1]
 const claimable=daily().list.filter(b=>!b.claimed&&bountyProgress(b)>=b.goal).length
 $('#bounty').innerHTML='Bounties'+(claimable?' <b>'+claimable+'</b>':'')
 $('#armory').textContent='Equipment · '+equippedItems().length+'/4'
 $('#herobtn').textContent='Hero '+'★'.repeat(acc.stars)
 $('#roster').replaceChildren()
 heroes.forEach((hero,index)=>{
  const b=document.createElement('button'),a=account.heroes[index]
  b.innerHTML=avatar(index)+'<small>'+(isUnlocked(index)?'★'+a.stars+' · Lv '+a.level:'LOCKED')+'</small>'
  b.title=hero.name;b.setAttribute('aria-label',hero.name);b.setAttribute('aria-pressed',i===index)
  if(!isUnlocked(index))b.classList.add('locked')
  b.onclick=()=>selectHero(index)
  $('#roster').append(b)
 })
 hud()
}
$('#begin').onclick=()=>{
 if(!isUnlocked(chosen)){if(recruit(chosen)){selectHero(chosen);show(heroes[chosen].name+' joins you','NEW WANDERER RECRUITED','<p>'+heroes[chosen].trait+'</p>',[['Wonderful']])}return}
 start()
}

// Hero: levels, stars and talents
function openHero(){
 const i=chosen,h=heroes[i],acc=account.heroes[i],q=buildHero(i)
 const cost=acc.stars<5&&starCost(acc.stars)
 const stat=(k,v)=>'<div><small>'+k+'</small>'+v+'</div>'
 const body=
  '<div class="herohead"><div class="mini">'+avatar(i)+'</div><div><div class="stars big">'+starText(acc.stars)+'</div>'+
  '<p>Level '+acc.level+' / '+levelCap(acc)+(acc.level<levelCap(acc)?' · '+acc.xp+' / '+xpNeed(acc.level)+' XP':' · Ascend to raise the cap')+'</p>'+
  '<p>'+acc.shards+' '+h.name+' shards</p></div></div>'+
  '<div class="stats">'+stat('Power',power(q))+stat('Damage',Math.round(q.damage*q.dmgMul))+stat('Attacks / s',(1/q.rate).toFixed(2))+
  stat('Health',q.max)+stat('Crit',Math.round(Math.min(.75,q.crit)*100)+'% ×'+q.critDmg.toFixed(2))+stat('Reduction',Math.round(Math.min(60,q.armor))+'%')+
  stat('Speed',Math.round(q.speed))+stat('Wind Step',q.dashCd.toFixed(2)+'s')+stat('Revives',q.lives)+'</div>'+
  '<h3>Talents</h3>'+h.talents.map(([l,name,desc])=>'<p class="perk'+(acc.level>=l?' done':'')+'">'+(acc.level>=l?'✓':'Lv '+l)+' · <b>'+name+'</b><span>'+desc+'</span></p>').join('')+
  '<h3>Star ranks</h3><p class="note">Each star: +8% damage and health, +10 level cap.</p>'+
  starPerks.map(([s,name,desc])=>'<p class="perk'+(acc.stars>=s?' done':'')+'">'+'★'.repeat(s)+' · <b>'+(s===3?h.signature[0]:name)+'</b><span>'+(s===3?h.signature[1]:desc)+'</span></p>').join('')
 const options=[]
 if(!isUnlocked(i))options.push([lockReason(i),null])
 else if(cost)options.push(['Ascend to '+'★'.repeat(acc.stars+1)+'<span>'+acc.shards+'/'+cost.shards+' shards · ◆ '+cost.jade+' Jade</span>',
  acc.shards>=cost.shards&&account.jade>=cost.jade?()=>{ascend(i);selectHero(i);openHero();announceUI(h.name+' ascended to ★'+account.heroes[i].stars)}:null])
 options.push(['Back'])
 show(h.name,'HERO · '+h.weapon.toUpperCase(),body,options,true)
}
function announceUI(msg){$('#notice').textContent=msg;setTimeout(()=>{if(state==='ready')$('#notice').textContent=''},2500)}

// Equipment
function itemTile(it,onclick){
 const b=document.createElement(onclick?'button':'div'),s=slotOf(it.slot),r=rarities[it.rarity]
 b.className='tile'+(it.rarity===4?' legend':'');b.style.setProperty('--r',r[1])
 b.innerHTML='<b>'+s.glyph+'</b><small>T'+it.tier+'</small>'+(it.plus?'<i>+'+it.plus+'</i>':'')+(isEquipped(it)?'<u>E</u>':'')
 b.title=it.name+' · '+r[0]+' '+s.name
 if(onclick)b.onclick=onclick
 return b
}
function itemDesc(it){
 const r=rarities[it.rarity],u=uniqueOf(it)
 return '<p class="itemname" style="color:'+r[1]+'">'+it.name+(it.plus?' +'+it.plus:'')+'</p>'+
  '<p>'+r[0]+' '+slotOf(it.slot).name+' · Tier '+it.tier+'</p>'+
  Object.entries(itemStats(it)).map(([k,v],j)=>'<p class="'+(j?'affix':'mainstat')+'">'+fmtStat(k,v)+'</p>').join('')+
  (u?'<p class="unique">'+u.desc+'</p>':'')
}
function currencies(){
 return '<p class="purse">◆ '+account.jade+' Jade · ◈ '+account.stones+' Spirit Stones · '+account.bag.length+'/'+bagCap+' items</p>'
}
function openArmory(){
 const body=document.createElement('div')
 body.innerHTML=currencies()
 const worn=document.createElement('div');worn.className='grid worn'
 for(const s of slots){
  const it=itemById(account.equip[s.id])
  if(it)worn.append(itemTile(it,()=>openItem(it)))
  else{const d=document.createElement('div');d.className='tile empty';d.innerHTML='<b>'+s.glyph+'</b><small>'+s.name+'</small>';worn.append(d)}
 }
 body.append(worn)
 const {t,u}=gearTotals()
 const totals=document.createElement('p');totals.className='totals'
 totals.innerHTML=Object.keys(t).length?Object.entries(t).map(([k,v])=>fmtStat(k,v)).join(' · ')+
  [...u].map(id=>'<br><b>'+uniqueList.find(x=>x.id===id).name+'</b> · '+uniqueList.find(x=>x.id===id).desc).join(''):'Equip gear found in runs. Golden elites drop chests, and the Summit Master drops rare gear.'
 body.append(totals)
 const bag=account.bag.filter(it=>!isEquipped(it)).sort((a,b)=>b.rarity-a.rarity||b.tier-a.tier||b.plus-a.plus)
 const grid=document.createElement('div');grid.className='grid'
 for(const it of bag)grid.append(itemTile(it,()=>openItem(it)))
 if(!bag.length)grid.innerHTML='<p class="note">Your bag is empty.</p>'
 body.append(grid)
 const junk=bag.filter(it=>it.rarity<2)
 show('Equipment','GEAR KEPT BETWEEN RUNS',body,[
  ['Salvage all Common & Fine · '+junk.length+' items<span>+'+junk.reduce((a,it)=>a+salvageValue(it),0)+' Spirit Stones</span>',junk.length?()=>{junk.forEach(salvage);save();openArmory()}:null],
  ['Back',()=>selectHero(chosen)]],true)
}
function openItem(it){
 const worn=itemById(account.equip[it.slot]),equipped=isEquipped(it)
 let body=itemDesc(it)
 if(worn&&!equipped){
  const a=itemStats(it),b=itemStats(worn)
  const diff=Object.keys(STATS).filter(k=>a[k]||b[k]).map(k=>{
   const d=(a[k]||0)-(b[k]||0);if(Math.abs(d)<.05)return ''
   return '<span class="'+(d>0?'up':'down')+'">'+(d>0?'▲ ':'▼ ')+fmtStat(k,Math.abs(d)).replace(/^[+−]/,'')+'</span>'
  }).join('')
  body+='<div class="compare"><small>COMPARED WITH '+worn.name.toUpperCase()+'</small>'+diff+'</div>'
 }
 const cost=enhanceCost(it)
 body+=currencies()
 show(slotOf(it.slot).name,rarities[it.rarity][0].toUpperCase(),body,[
  [equipped?'Unequip':'Equip',()=>{equip(it);openItem(it)}],
  [it.plus>=10?'Fully enhanced':'Enhance to +'+(it.plus+1)+'<span>◈ '+cost.stones+' Spirit Stones · ◆ '+cost.jade+' Jade</span>',
   it.plus<10&&account.stones>=cost.stones&&account.jade>=cost.jade?()=>{enhance(it);openItem(it)}:null],
  ['Salvage<span>'+(equipped?'Unequip first':'+'+salvageValue(it)+' Spirit Stones')+'</span>',equipped?null:()=>{salvage(it);save();openArmory()}],
  ['Back',openArmory]],true)
}

// Jade upgrades
function shop(){
 if(state==='running'){pauseGame();return}
 show('Cultivation hall','◆ '+account.jade+' JADE · PERMANENT UPGRADES',
  '<p>Spend Jade earned from runs. Upgrades apply to every hero.</p><p>Best survival time '+clock(account.best)+(persistent?'':' · Storage unavailable, session only')+'</p>',
  [...paths.map(([name,desc,max,price],i)=>{
   const rank=account.ranks[i],cost=price(rank)
   return [name+'  '+rank+'/'+max+' · '+(rank>=max?'Mastered':'◆ '+cost)+'<span>'+desc+'</span>',
    rank<max&&cost<=account.jade?()=>{account.jade-=cost;account.ranks[i]++;save();selectHero(chosen);shop()}:null]
  }),['Back',()=>selectHero(chosen)]])
}

function progress(){
 const t=account.totals
 show('Path of cultivation',account.fame+' RENOWN · '+account.wins+' VICTORIES',
  '<p>Gain 1 Renown per enemy defeated, 5 per elite, and 50 per boss victory.</p>'+
  '<p class="note">'+t.runs+' runs · '+t.kills+' foes · '+t.elites+' elites · '+t.items+' items found</p>'+
  realms.map(([n,title,reward])=>'<p class="realm">'+(account.fame>=n?'✓ ':n+' · ')+title+'<span>'+reward+'</span></p>').join(''),[['Back']])
}
$('#rank').onclick=progress

function openBounties(){
 const d=daily()
 const list=d.list.map(b=>{
  const type=bountyTypes.find(t=>t.id===b.type),n=bountyProgress(b),done=n>=b.goal
  const shown=b.type==='seconds'?Math.floor(n/60)+'/'+b.goal/60+' min':n+'/'+b.goal
  return [(b.claimed?'✓ ':'')+type.text(b.goal)+'<span>'+shown+(b.claimed?' · Claimed':' · ◆ '+bountyReward.jade+' · ◈ '+bountyReward.stones+' · '+bountyReward.shards+' hero shards')+'</span>'+
   '<meter value="'+n/b.goal+'"></meter>',!b.claimed&&done?()=>{
    const hero=claimBounty(b);openBounties();announceUI('+'+bountyReward.shards+' '+heroes[hero].name+' shards')}:null]
 })
 const all=d.list.every(b=>b.claimed)
 list.push([(d.bonus?'✓ ':'')+'Complete all three<span>'+(d.bonus?'Claimed':'An Epic or better item and 5 hero shards')+'</span>',all&&!d.bonus?()=>{
  const {item}=claimBonus();account.bag.includes(item)?openItem(item):openArmory()}:null])
 list.push(['Back',()=>selectHero(chosen)])
 show('Daily bounties','NEW CONTRACTS EVERY DAY','<p>Progress counts across every run today.</p>',list)
}
$('#bounty').onclick=openBounties

function openLibrary(){
 const h=heroes[chosen]
 const manuals=manualIds.map(id=>{
  const n=Math.min(pagesPerManual,account.pages[id]||0),a=arts[id]
  return '<p class="perk'+(n>=pagesPerManual?' done':'')+'">'+(n>=pagesPerManual?'✓':n+'/'+pagesPerManual+' pages')+' · <b>'+(n?a.name:'Unknown manual')+'</b><span>'+(n?a.desc:'Find pages in elite chests and from the Summit Master.')+'</span></p>'
 }).join('')
 const recipes='<p class="perk">'+h.weapon+' mastery '+(account.heroes[chosen].stars>=5?3:4)+' + Spirit Seal → <b>'+h.art+'</b><span>'+h.evolution+'</span></p>'+
  evolutions.map(ev=>{
   const hidden=Object.keys(ev.need).some(k=>arts[k].manual&&!learned(k))
   return '<p class="perk">'+(hidden?'??? → <b>???</b><span>Learn the required manual to reveal this union.</span>':
    Object.entries(ev.need).map(([k,n])=>arts[k].name+' '+n).join(' + ')+' → <b>'+ev.name+'</b><span>'+ev.desc+'</span>')+'</p>'
  }).join('')
 show('Martial library','EVOLUTIONS & MANUALS','<h3>Evolutions</h3>'+recipes+'<h3>Secret manuals</h3><p class="note">Collect '+pagesPerManual+' pages to add a new art to your level-up choices.</p>'+manuals,
  [['Back',()=>selectHero(chosen)]],true)
}
$('#recipe').onclick=openLibrary
$('#armory').onclick=openArmory
$('#herobtn').onclick=openHero
$('#gear').onclick=()=>pauseGame()

$('#journey').onclick=()=>show('Choose a trial','SURVIVE 3 MINUTES · DEFEAT THE MASTER','',
 [...stages.map((name,i)=>{
  const unlocked=!i||rankIndex()>i
  return [name+'<span>'+stageInfo[i]+(unlocked?' · Tribulation unlocked: '+account.peril[i]:' · Unlock at '+realms[i+1][0]+' Renown')+'</span>',
   unlocked?()=>{stage=i;peril=Math.min(peril,account.peril[i]);account.peril[i]?choosePeril():selectHero(chosen)}:null]
 }),['Back']])
function choosePeril(){
 const max=account.peril[stage]
 show('Tribulation',stages[stage].toUpperCase()+' · BEAT THE MASTER TO CLIMB',
  '<p>Each tribulation: +25% enemy health, +12% enemy damage, more elites, better loot, and +15% Jade.</p>',
  [...Array.from({length:max+1},(_,n)=>[(n===peril?'◆ ':'')+(n?'Tribulation '+n:'No tribulation')+
   '<span>Gear tier '+(1+stage*2+n)+(n?' · enemies +'+n*25+'% health':'')+'</span>',()=>{peril=n;selectHero(chosen)}]),['Back']])
}

$('#shop').onclick=shop
$('#pause').onclick=()=>state==='ready'?show('How to play','HOW TO PLAY',
 '<p>Move with WASD, arrows or drag. Attacks are automatic. Use Space or Wind Step to dash. Collect green qi to learn arts during a run.</p>'+
 '<p>Golden elites drop treasure chests with equipment, hero shards and manual pages. Defeat the Summit Master for rare gear.</p>'+
 '<p>Between runs: equip and enhance gear, level heroes and ascend them with shards, spend Jade on permanent upgrades, and claim daily bounties. Beat a trial to unlock its next Tribulation.</p>',[['Back']]):pauseGame()
