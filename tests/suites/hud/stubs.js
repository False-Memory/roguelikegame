// STUBS for every contract global hud.js reads. Test-only; mirrors the shapes in SPEC.md.
const $=s=>document.querySelector(s)
const pick=list=>list[Math.floor(Math.random()*list.length)]
const heroes=[
 {name:'Lin Yue',weapon:'Jade Sword',weaponId:'sword',color:'#81ffe1'},
 {name:'Mei Lan',weapon:'Silk Fan',weaponId:'fan',color:'#ffac92'},
 {name:'Shen Wu',weapon:'Sun Staff',weaponId:'staff',color:'#ffda79'},
 {name:'Gu Feng',weapon:'Twin Daggers',weaponId:'daggers',color:'#c7a6ff'}]
const stages=['Bamboo Court','Ember Pass','Moon Shrine']
const realms=[[0,'Initiate','Bamboo Court and two wanderers'],[75,'Disciple','Shen Wu and his Sun Staff'],[225,'Adept','Ember Pass · faster enemies, +25% Jade']]
const rarities=[['Common','#c9c6b8'],['Fine','#7fd47f'],['Rare','#6aaaff'],['Epic','#c582ff'],['Legendary','#ffb54a']]
const slots=[{id:'charm',name:'Charm',glyph:'符'},{id:'robe',name:'Robe',glyph:'衣'},{id:'boots',name:'Boots',glyph:'靴'},{id:'pendant',name:'Pendant',glyph:'玉'}]
const pagesPerManual=3
const account={jade:350,pages:{iron:2,knives:1},heroes:heroes.map(()=>({level:7,xp:120,stars:2,shards:4}))}
const xpNeed=level=>50+level*35
const levelCap=h=>h.stars*10
const rankIndex=()=>2

const hudW=(id,name,glyph,color,extra={})=>({id,kind:'weapon',name,glyph,color,max:5,desc:name+' strikes nearby foes.',levels:[],...extra})
const hudP=(id,name,glyph,color,max=5)=>({id,kind:'passive',name,glyph,color,max,desc:name+' strengthens you.',levels:[]})
const hudI=(id,name,glyph,color)=>({id,kind:'inscription',name,glyph,color,max:3,desc:name+' marks every weapon hit.',levels:[]})
const arts=Object.fromEntries([
 hudW('sword','Jade Sword','剑','#81ffe1',{hero:0,signature:true,awaken:{name:'Heavenfall',desc:'Each strike adds a fan of five blades',needs:'seal'}}),
 hudW('spirit','Sword Spirit','灵','#9fe7ff',{hero:0,awaken:{name:'Sovereign Spirit',desc:'Three swords',needs:'thread'}}),
 hudW('bell','Jade Bell','钟','#a7fbe0',{awaken:{name:'Heaven’s Chime',desc:'Wider, heals, pulls qi',needs:'mist'}}),
 hudW('palm','Lightning Palm','雷','#8fc8ff',{manual:true,awaken:{name:'Nine Heavens Thunder',desc:'Twice as often',needs:'thunder'}}),
 hudW('gourd','Drunkard’s Gourd','酒','#ff9b5e',{awaken:{name:'Dragon’s Breath Wine',desc:'Bigger pools',needs:'dew'}}),
 hudW('spear','Dragon Spear','枪','#7fd4ff',{awaken:{name:'Azure Dragon Lunge',desc:'Front and back',needs:'fang'}}),
 hudW('hammer','Meteor Hammer','锤','#d9b27a',{awaken:{name:'Falling Star',desc:'Two hammers',needs:'giant'}}),
 hudP('fang','Tiger Fang','虎','#ff8a64'),hudP('thunder','Thunder Hand','霆','#d6c2ff'),hudP('mist','Gathering Mist','雾','#9fe7ff',3),
 hudP('dew','Spring Dew','露','#8ef09a'),hudP('giant','Mountain Stance','岳','#d9b27a'),hudP('seal','Spirit Seal','印','#ffd27a',3),hudP('thread','Silk Thread','丝','#f2b8d8',3),
 hudP('iron','Iron Shirt','铁','#b8c4c8',3),hudP('knives','Flying Daggers','匕','#e6dbff'),
 hudI('flame','Flame Scripture','火','#ff7a4e'),hudI('frost','Frost Sutra','霜','#9fd8ff'),hudI('volt','Thunder Verse','电','#f4e06a')
].map(a=>[a.id,a]))
const fusions=[
 {id:'tribulation',name:'Tribulation Bell',glyph:'劫',color:'#b9a2ff',desc:'Each toll calls a storm of lightning that chains between every foe it touches.',needs:['bell','palm']},
 {id:'myriad',name:'Myriad Swords Homecoming',glyph:'万',color:'#81ffe1',desc:'A river of blades circles out and returns through everything in its path.',needs:['sword','spirit'],hero:0}]

let state='ready',time=0,kills=0,peril=0,stage=0,boss=null,p=null,run=null
const runLength=180
const hudLog=[]                    // every stubbed game call, in order, for assertions
const clock=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
const jadeReward=()=>Math.floor(run.jade*(1+p.jadeFind))
function hudStubPlayer(){
 return {hero:0,stars:2,heroLevel:7,x:0,y:0,max:112,hp:112,armor:8,regen:.4,lives:1,damage:15,dmgMul:1.22,haste:1.12,area:1.1,count:1,pierce:0,
  crit:.12,critDmg:1.75,speed:207,dashCd:1.82,dashCharges:1,pickup:120,xpMul:1.1,jadeFind:.2,luck:.12,heroXpMul:1,rerolls:2,banishes:1,
  weaponSlots:3,passiveSlots:4,inscriptionSlots:2,wardCd:0,ward:false,flags:new Set(),uniques:new Set(),
  inv:0,dash:0,cool:0,charges:1,xp:3,level:1,goal:5,weapons:{sword:1},passives:{},inscriptions:{},awake:{},fused:{}}
}
function start(){
 p=hudStubPlayer();time=0;kills=0;boss=null
 run={jade:0,elites:0,events:0,hits:0,dmg:{},event:null,loot:{items:[],stones:0,shards:[0,0,0,0],pages:{}}}
 state='running';hudLog.push('start');hudStart()
}
function ready(){state='ready';hudLog.push('ready');hudReset()}
function resume(){state='running';hudLog.push('resume');hudClose()}
function pauseGame(){if(state!=='running')return;state='paused';hudLog.push('pause');hudPause()}
function dash(){hudLog.push('dash');if(state!=='running'||p.charges<=0)return;p.charges--;p.cool=p.dashCd}
function hallOpen(page){hudLog.push('hall:'+page)}
function end(won=false){
 if(!['running','paused','choosing'].includes(state))return
 state='over';hudLog.push('end')
 hudResults({won,hero:p.hero,stage,peril,time,kills,elites:run.elites,events:run.events,jade:jadeReward()+(won?40:0),fame:kills+run.elites*5+(won?50:0),
  stones:run.loot.stones,xp:Math.floor(time*1.2+kills*.3),levelBefore:6,levelAfter:won?8:7,capped:false,shards:run.loot.shards,pages:run.loot.pages,
  learned:won?['Iron Shirt']:[],items:run.loot.items,salvaged:won?2:0,perilUnlocked:won,rankUp:won,dmg:run.dmg,build:(()=>{try{return artSummary()}catch(err){return null}})()})
}

function artSummary(){
 const entry=(id,level)=>{const a=arts[id];return {id,name:p.awake[id]?a.awaken.name:a.name,glyph:a.glyph,color:a.color,level,max:a.max,awake:!!p.awake[id],fused:false}}
 const list=o=>Object.entries(o).map(([id,l])=>entry(id,l))
 const weapons=list(p.weapons)
 for(const f of fusions)if(p.fused[f.id])weapons.push({id:f.id,name:f.name,glyph:f.glyph,color:f.color,level:1,max:1,awake:false,fused:true})
 const recipes=weapons.filter(w=>!w.fused).map(w=>{const a=arts[w.id],need=arts[a.awaken.needs]
  return {text:a.name+' '+w.level+'/'+a.max+' + '+need.name+(p.passives[need.id]?' ✓':'')+' → '+a.awaken.name,done:w.awake}})
 return {weapons,passives:list(p.passives),inscriptions:list(p.inscriptions),recipes}
}
let hudStubDeck=[]                 // queued hands for artChoices; falls back to a generated hand
function hudStubChoice(id,log=hudLog){
 const f=fusions.find(x=>x.id===id)
 if(f)return {id,kind:'fusion',name:f.name,glyph:f.glyph,color:f.color,desc:f.desc,level:1,max:1,isNew:true,tag:'UNION',hint:f.needs.map(w=>arts[w].awaken.name).join(' + '),
  apply(){log.push('apply:'+id);for(const w of f.needs)delete p.weapons[w];p.fused[id]=true}}
 const a=arts[id],bag=p[a.kind+'s'],level=(bag[id]||0)+1
 return {id,kind:a.kind,name:a.name,glyph:a.glyph,color:a.color,desc:a.desc,level,max:a.max,isNew:level===1,
  tag:a.hero!==undefined?heroes[a.hero].name+' only':a.manual?'Manual':'',hint:a.awaken&&level===1?'Awakens with '+arts[a.awaken.needs].name:'',
  apply(){log.push('apply:'+id);bag[id]=level}}
}
const hudBanished=new Set()
function artChoices(n=3){
 hudLog.push('artChoices')
 const hand=hudStubDeck.length?hudStubDeck.shift():Object.keys(arts).filter(id=>!hudBanished.has(id)&&(p[arts[id].kind+'s'][id]||0)<arts[id].max).sort(()=>Math.random()-.5).slice(0,n)
 return hand.filter(id=>!hudBanished.has(id)).map(id=>hudStubChoice(id))
}
function artBanish(id){hudLog.push('banish:'+id);hudBanished.add(id)}

// Game-like input and refresh loop, as game.js does it per the contract: input ignored while modal.open,
// Esc/P pause (with preventDefault), Space dashes; hud() about every 90 ms.
const keys=new Set()
window.addEventListener('keydown',e=>{
 const k=e.key.toLowerCase()
 if(modal.open)return
 hudLog.push('gamekey:'+k)
 if(k===' '&&state==='running'){e.preventDefault();dash()}
 if(k==='escape'||k==='p'){e.preventDefault();pauseGame()}
 else keys.add(k)
})
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
let hudStubLast=0
function hudStubFrame(now){
 if(now-hudStubLast>90){hud();hudStubLast=now}
 requestAnimationFrame(hudStubFrame)
}
requestAnimationFrame(hudStubFrame)
