// The arsenal: weapons, passives, inscriptions, awakenings and unions (fusions).
// Data first (arts, fusions, manualIds), then the run state, shared combat primitives
// (projectiles, ground zones, delayed strikes, status effects), one small kit per weapon and
// union, the choice deck, and drawing. Every helper and state name here starts with `art`.

// game.js loads after this file (and not at all in the arsenal test harness), so its wave-8 hooks are reached
// through these two: artEmit(name, a, b, c) → gameEmit, artTune(key) → runTune[key] (1 without game.js).
function artEmit(name,a,b,c){if(typeof gameEmit==='function')gameEmit(name,a,b,c)}
function artTune(key){return typeof runTune==='object'?runTune[key]:1}

// ---- Registries ----
function artWeapon(id,name,glyph,color,desc,levels,awaken,extra){
 return Object.assign({id,kind:'weapon',name,glyph,color,max:5,desc,levels,awaken},extra)
}
function artPassive(id,name,glyph,color,desc,levels,extra){
 return Object.assign({id,kind:'passive',name,glyph,color,max:levels.length,desc,levels},extra)
}
function artInscription(id,name,glyph,color,desc,levels){
 return {id,kind:'inscription',name,glyph,color,max:3,desc,levels}
}
const arts=Object.fromEntries([
 // Signature weapons (one per hero)
 artWeapon('sword','Jade Sword','剑','#81ffe1','Piercing blades fly at the nearest foe.',
  ['A piercing blade flies at the nearest foe every 0.5s','+20% damage','Fire one more blade per strike',
   'Blades pierce two more foes','Strike 15% faster'],
  {name:'Heavenfall',desc:'Every strike adds a fan of five golden blades.',needs:'seal'},{hero:0,signature:true}),
 artWeapon('fan','Silk Fan','扇','#ffac92','Petals fan out and return, cutting both ways.',
  ['Three petals fan out toward the nearest foe and fly back to you','+20% damage','Throw one more petal',
   '+20% damage · petals fly farther','Throw 15% faster'],
  {name:'Phoenix Bloom',desc:'Returning petals burst into flame around the foes they cut.',needs:'seal'},{hero:1,signature:true}),
 artWeapon('staff','Sun Staff','棍','#ffda79','Sweeps every foe within reach.',
  ['Sweep every foe within reach every 0.7s','+20% damage','Reach 15% farther',
   '+20% damage · sweeps knock foes back','Sweep 15% faster'],
  {name:'Solar Wheel',desc:'A second, wider blazing sweep follows every strike.',needs:'seal'},{hero:2,signature:true}),
 artWeapon('daggers','Twin Daggers','刺','#c7a6ff','Rapid daggers at close range.',
  ['Throw two daggers at the nearest close foe every 0.3s','+20% damage','Throw one more dagger',
   '+20% damage · daggers fly farther','Throw 15% faster'],
  {name:'Shadow Lotus',desc:'Five daggers per throw, and each one ricochets to a new foe.',needs:'seal'},{hero:3,signature:true}),
 artWeapon('guqin','Pine-Wind Guqin','琴','#9cc4ff','Sound waves widen as they fly and pass through every foe.',
  ['Pluck a sound wave at the nearest foe every 0.8s; it widens and passes through every foe. Plays 30% faster while you stand still','+20% damage',
   'Play one more wave per note','+20% damage · waves travel farther','Play 15% faster'],
  {name:'Flowing Water',desc:'Every third note is also a full ring that slows the foes it strikes.',needs:'seal'},{hero:4,signature:true}),
 artWeapon('brush','Judge’s Brush','笔','#efe2c0','Paints an ink stroke along your path that bursts a moment later.',
  ['Paint an ink stroke along your path that bursts and slows foes. Flick ink at the nearest foe, twice as often standing still',
   '+20% damage','Strokes 25% wider','+20% damage · strokes burst a second time','Paint and flick 15% faster'],
  {name:'Dragon-and-Snake Script',desc:'Strokes burn in cinnabar fire and every fourth stroke also flicks ink at a foe when it bursts.',needs:'seal'},{hero:5,signature:true}),
 artWeapon('ringdao','Nine-Ring Broadsword','刀','#c3e070','Heavy cleaves light nine rings; at nine, a roaring spin stuns all around.',
  ['Cleave a wide arc before you every 0.95s, knocking foes back; each cleave lights one of nine rings','+20% damage',
   'Wider, longer cleaves','+20% damage · cleaves hurl foes back','Cleave 15% faster'],
  {name:'Nine Dragons Return',desc:'Each cleave sends a crescent of blade qi flying ahead, and the roar comes at six rings.',needs:'seal'},{hero:6,signature:true}),
 // Hero-exclusive weapons
 artWeapon('spirit','Sword Spirit','灵','#9fe7ff','A flying sword circles you and lunges through nearby foes.',
  ['A flying sword circles you and lunges through a nearby foe every 1.5s','+25% damage','Lunges 25% more often',
   'A second sword joins the circle','+25% damage · lunges reach farther'],
  {name:'Sovereign Spirit',desc:'Three radiant swords circle you and lunge in turn.',needs:'thread'},{hero:0,unlock:{level:3}}),
 artWeapon('ribbon','Crimson Ribbon','绫','#ff6f8e','Lashes a wide arc in your facing direction, dragging foes.',
  ['Lash a 120° arc in your facing direction every 1.3s, dragging foes along','+25% damage','A wider, longer arc',
   'A second lash strikes behind you','+25% damage · lash 20% faster'],
  {name:'Dancing Aurora',desc:'The ribbon lashes a full circle and leaves drifting petals that cut.',needs:'swift'},{hero:1,unlock:{level:3}}),
 artWeapon('quake','Mountain Stomp','岳','#d9a066','A periodic shockwave that knocks foes back and stuns them.',
  ['Stomp every 2.5s: a shockwave that knocks foes back and stuns them briefly','+25% damage','Shockwave 20% wider',
   'Stomp every 2.1s · stuns last twice as long','+30% damage'],
  {name:'Five Peaks Collapse',desc:'Five stone peaks erupt around you and two aftershock rings follow.',needs:'dew'},{hero:2,unlock:{level:3}}),
 artWeapon('shade','Shadow Clone','影','#9d7bff','A clone trails you and repeats your dagger attacks.',
  ['A shadow clone trails you and repeats your dagger throws at half damage','Clone daggers deal 60% of your dagger damage',
   'The clone throws one more dagger','Clone daggers deal 75% of your dagger damage','Clone hits are 15% more likely to crit'],
  {name:'Thousand Shades',desc:'Two clones, and their hits are far more likely to crit.',needs:'thunder'},{hero:3,unlock:{level:3}}),
 // Common weapons
 artWeapon('bell','Jade Bell','钟','#a7fbe0','A damaging pulse around you every 2 seconds.',
  ['Ring a pulse every 2s that damages every foe around you','+30% damage','Pulse reaches 15% farther',
   '+40% damage','Ring every 1.7s'],
  {name:'Heaven’s Chime',desc:'Wider golden pulses that heal you and pull in qi.',needs:'mist'}),
 artWeapon('knives','Flying Daggers','匕','#e6dbff','Hurls daggers at random foes.',
  ['Hurl two daggers at random foes every second','Hurl one more dagger','+25% damage',
   'Hurl one more dagger','Daggers pierce one more foe'],
  {name:'Storm of Knives',desc:'Four blades orbit you, shredding anything they touch.',needs:'eye'},{manual:true}),
 artWeapon('palm','Lightning Palm','雷','#8fc8ff','Lightning strikes random foes.',
  ['Lightning strikes two random foes every 2.5s','+20% damage','Strike one more foe','+20% damage','Strike every 2.1s'],
  {name:'Nine Heavens Thunder',desc:'Lightning strikes twice as often and hits two more foes, each strike at 70% damage.',needs:'thunder'},{manual:true}),
 artWeapon('gourd','Drunkard’s Gourd','酒','#ff9b5e','Lobs a gourd that leaves a burning pool.',
  ['Lob a gourd every 2.4s; it shatters into a pool of burning wine','+20% damage · pools burn 1s longer',
   'Lob one more gourd','Pools 25% wider','+25% damage'],
  {name:'Dragon’s Breath Wine',desc:'Bigger golden pools that set foes ablaze; burning foes spread the fire when they fall.',needs:'dew'}),
 artWeapon('spear','Dragon Spear','枪','#7fd4ff','Thrusts through a long line in your move direction.',
  ['Thrust through a long line in your move direction every 1.5s, knocking foes back','+20% damage',
   'Thrusts reach 25% farther','A second, lighter thrust follows','+25% damage'],
  {name:'Azure Dragon Lunge',desc:'Thrusts front and back and launches a piercing dragon wave.',needs:'fang'}),
 artWeapon('talisman','Paper Talismans','符','#ffe08a','Homing talismans that explode on contact.',
  ['Release two homing talismans every 1.6s that explode on contact','+20% damage','Release one more talisman',
   'Explosions 30% wider','+25% damage'],
  {name:'Sunfire Seals',desc:'Explosions leave burning sun sigils on the ground.',needs:'scholar'}),
 artWeapon('hammer','Meteor Hammer','锤','#d9b27a','A heavy hammer orbits you on a chain.',
  ['A meteor hammer whirls around you on its chain and lashes out at foes in reach','+20% damage','Whirls and lashes 25% faster',
   'A heavier head: bigger, with stronger knockback','+25% damage'],
  {name:'Falling Star',desc:'Two blazing hammers that slam down every few seconds.',needs:'giant'}),
 // Passives: stat boosts that double as awakening catalysts
 artPassive('fang','Tiger Fang','虎','#ff8a64','+2 damage to every hit.',
  ['+2 damage','+2 damage','+2 damage','+2 damage','+2 damage']),
 artPassive('thunder','Thunder Hand','霆','#d6c2ff','Attack 10% faster.',
  ['+10% attack speed','+10% attack speed','+10% attack speed','+10% attack speed','+10% attack speed']),
 artPassive('rain','Sword Rain','雨','#8fd0ff','+1 projectile for every projectile weapon.',
  ['+1 projectile','+1 projectile']),
 artPassive('dew','Spring Dew','露','#8ef09a','+20 max health and restore 45.',
  ['+20 max health · restore 45','+20 max health · restore 45','+20 max health · restore 45',
   '+20 max health · restore 45','+20 max health · restore 45']),
 artPassive('mist','Gathering Mist','雾','#b8e8ff','+55 qi pickup range.',
  ['+55 pickup range','+55 pickup range','+55 pickup range']),
 artPassive('giant','Mountain Stance','山','#c9a27a','+10% area for every weapon.',
  ['+10% area','+10% area','+10% area','+10% area','+10% area']),
 artPassive('swift','Swallow Step','燕','#a8f0d0','Move faster and recharge Wind Step sooner.',
  ['+10 move speed · Wind Step 7% faster','+10 move speed · Wind Step 7% faster','+10 move speed · Wind Step 7% faster',
   '+10 move speed · Wind Step 7% faster','+10 move speed · Wind Step 7% faster']),
 artPassive('scholar','Scholar’s Insight','书','#f2e2b0','Gain 8% more qi.',
  ['+8% qi gained','+8% qi gained','+8% qi gained','+8% qi gained','+8% qi gained']),
 artPassive('seal','Spirit Seal','印','#ffd27a','+8% attack speed · awakens your signature weapon.',
  ['+8% attack speed','+8% attack speed','+8% attack speed']),
 artPassive('iron','Iron Shirt','铁','#b8c4c8','Take 5% less damage.',
  ['5% damage reduction','+5% damage reduction','+5% damage reduction','+5% damage reduction','+5% damage reduction'],{manual:true}),
 artPassive('lotus','Blood Lotus','莲','#ff7f9b','Kills have a chance to heal 2.',
  ['5% of kills heal 2','10% of kills heal 2','15% of kills heal 2','20% of kills heal 2','25% of kills heal 2'],{manual:true}),
 artPassive('eye','Eagle Eye','鹰','#ffcf6a','+5% crit chance and +15% crit damage.',
  ['+5% crit chance · +15% crit damage','+5% crit chance · +15% crit damage','+5% crit chance · +15% crit damage',
   '+5% crit chance · +15% crit damage','+5% crit chance · +15% crit damage'],{manual:true}),
 artPassive('shield','Qi Shield','盾','#7fe0ff','A ward blocks one hit and recharges.',
  ['A ward blocks one hit · recharges in 15s, or 15% sooner if yours is already faster',
   'Ward recharges in 13s or 15% sooner, whichever is faster','Ward recharges in 11s or 15% sooner, whichever is faster',
   'Ward recharges in 9s or 15% sooner, whichever is faster','Ward recharges in 7s or 15% sooner, whichever is faster'],{manual:true}),
 // Hero-exclusive passives
 artPassive('thread','Silk Thread','丝','#f2b8d8','Projectiles pierce more foes.',
  ['+1 pierce','+8% damage','+1 pierce','+8% damage','+1 pierce'],{hero:0,unlock:{level:6}}),
 artPassive('rhythm','Dancer’s Rhythm','舞','#ffb3c7','Attack speed builds while you keep moving.',
  ['Up to +6% attack speed while moving','Up to +12% attack speed while moving','Up to +18% attack speed while moving',
   'Up to +24% attack speed while moving','Up to +30% attack speed while moving'],{hero:1,unlock:{level:6}}),
 artPassive('goldbell','Golden Bell Body','金','#f7c948','Take less damage and reflect harm onto foes that touch you.',
  ['4% damage reduction · touching foes take 90% damage','+4% damage reduction · touching foes take 120% damage',
   '+4% damage reduction · touching foes take 150% damage','+4% damage reduction · touching foes take 180% damage','+4% damage reduction · touching foes take 210% damage'],{hero:2,unlock:{level:6}}),
 artPassive('mark','Assassin’s Mark','痕','#b98cff','Bonus damage to elites, bosses and unhurt foes.',
  ['+8% damage to elites, bosses and foes above 70% health','+16% damage to elites, bosses and foes above 70% health','+24% damage to elites, bosses and foes above 70% health',
   '+32% damage to elites, bosses and foes above 70% health','+40% damage to elites, bosses and foes above 70% health'],{hero:3,unlock:{level:6}}),
 // Inscriptions: an on-hit effect added to every weapon
 artInscription('flame','Flame Scripture','火','#ff7a4e','Hits ignite foes, burning them over time.',
  ['Hits burn for 30% of their damage per second for 2s','Hits burn for 45% of their damage per second for 2s','Hits burn for 60% of their damage per second for 3s']),
 artInscription('frost','Frost Sutra','霜','#9fd8ff','Hits chill and slow foes, with a chance to freeze.',
  ['Hits slow foes for 1.5s · 4% chance to freeze for 1s','Hits slow foes for 2s · 7% chance to freeze for 1s','Hits slow foes for 2.5s · 10% chance to freeze for 1s · frozen foes take 20% more damage']),
 artInscription('volt','Thunder Verse','电','#f4e06a','Hits can arc lightning to nearby foes.',
  ['10% of hits arc to 2 nearby foes for 50% damage','15% of hits arc to 3 nearby foes for 50% damage','20% of hits arc to 4 nearby foes for 70% damage']),
 artInscription('venom','Venom Canon','毒','#8fe36a','Hits stack poison; poisoned foes take more damage.',
  ['Hits add poison (up to 5 stacks) · +2% damage taken per stack','Hits add poison (up to 8 stacks) · +2% damage taken per stack','Hits add poison (up to 12 stacks) · +3% damage taken per stack']),
 artInscription('gale','Gale Mantra','风','#c8f5e0','Hits knock foes back; projectiles fly faster and larger.',
  ['Hits push foes back · projectiles 15% faster and larger','Stronger push · projectiles 30% faster and larger',
   'Strongest push · projectiles 45% faster and larger'])
].map(a=>[a.id,a]))
const manualIds=Object.keys(arts).filter(id=>arts[id].manual)

// Unions: two awakened weapons forged into one.
const fusions=[
 {id:'tribulation',name:'Tribulation Bell',glyph:'劫',color:'#c3a6ff',needs:['bell','palm'],
  desc:'Each toll heals you, pulls in qi and calls a storm of chaining lightning.'},
 {id:'wildfire',name:'Samadhi Wildfire',glyph:'焰',color:'#7fe3ff',needs:['gourd','talisman'],
  desc:'Blue-fire talismans leave pools of true fire that leap to nearby foes.'},
 {id:'halberd',name:'Heaven-Splitting Halberd',glyph:'戟',color:'#ffd36b',needs:['spear','hammer'],
  desc:'A full crescent swing around you, then a strike that splits the field in two.'},
 {id:'tempest',name:'Iron Tempest',glyph:'飙',color:'#c9d3e0',needs:['knives','hammer'],
  desc:'Counter-turning rings of hammers and blades fling knives in every direction.'},
 {id:'myriad',name:'Myriad Swords Homecoming',glyph:'万',color:'#b8fff0',needs:['sword','spirit'],hero:0,unlock:{level:10},
  desc:'A spiral of swords sweeps out and home again while three spirit swords lunge.'},
 {id:'vermilion',name:'Vermilion Bird Dance',glyph:'朱',color:'#ff6a3d',needs:['fan','ribbon'],hero:1,unlock:{level:10},
  desc:'A fire bird circles you, scorching its path and shedding returning feathers.'},
 {id:'pillar',name:'Pillar of the Sun',glyph:'曜',color:'#ffcf4a',needs:['staff','quake'],hero:2,unlock:{level:10},
  desc:'A burning solar aura, and pillars of sunlight that crush and stun.'},
 {id:'eclipse',name:'Eclipse Assassination',glyph:'蚀',color:'#9a6bff',needs:['daggers','shade'],hero:3,unlock:{level:10},
  desc:'Ricocheting shadow daggers, and clones that blink to the strongest foes to execute them.'}
]

// ---- Run state ----
// Everything that lives for one run: per-weapon state, projectiles, ground zones, delayed strikes,
// visual effects and the set of enemies carrying status effects. artInit replaces it.
let artRun=null
const artCaps={shots:240,zones:34,vfx:200,later:160,sick:260}
function artFresh(){
 return {banned:new Set(),consumed:new Set(),told:new Set(),ws:{},shots:[],zones:[],vfx:[],later:[],sick:new Set(),
  volts:0,flow:0,flowHaste:0}
}
const artBags={weapon:'weapons',passive:'passives',inscription:'inscriptions'}
const artCount=o=>Object.keys(o).length
const artFusion=id=>fusions.find(f=>f.id===id)
function artLevel(id){
 const a=arts[id]
 return a?p[artBags[a.kind]][id]||0:0
}
function artSlotsUsed(kind){
 return kind==='weapon'?artCount(p.weapons)+artCount(p.fused):artCount(p[artBags[kind]])
}
function artSlotCap(kind){
 return kind==='weapon'?p.weaponSlots:kind==='passive'?p.passiveSlots:p.inscriptionSlots
}
const artForHero=def=>def.hero===undefined||def.hero===p.hero
// Talent flags from buildHero: 'fanReturn', 'staffHeal', 'ghost'.
const artFlag=name=>!!(p.flags&&p.flags.has(name))
// Can one more level be gained right now? (Ignores manual gating and banishes, like artGrant.)
function artCanGain(id){
 const a=arts[id]
 if(!a||!artForHero(a)||artRun.consumed.has(id))return false
 const lv=artLevel(id)
 return lv<a.max&&(lv>0||artSlotsUsed(a.kind)<artSlotCap(a.kind))
}
function artOfferable(id){
 return artCanGain(id)&&!artRun.banned.has(id)&&(!arts[id].manual||learned(id))&&artUnlocked(arts[id])&&!artWardBarred(id)
}
// The Vow of the Single Breath forbids every ward: the arts whose whole effect is a ward are not offered then.
const artWardArts=new Set(['shield','parry','gate'])
const artWardBarred=id=>artWardArts.has(id)&&typeof vowDegree==='function'&&vowDegree('breath')>0
// Signature weapons awaken one level early at five stars.
function artAwakenAt(id){
 const a=arts[id]
 return a.max-(a.signature&&a.hero===p.hero&&p.stars>=5?1:0)
}
function artForgeable(f){
 return artForHero(f)&&!p.fused[f.id]&&f.needs.every(w=>p.weapons[w]&&p.awake[w])
}

// ---- Wave 8: arsenal unlocks (W8-WEAPONS "Unlock rules and infra") ----
// A hero's exclusive arts carry unlock:{level,stars}; a locked one is never offered, never a union card.
// Grants (artGrant, artForge, startWith) are not gated. account.arsenal={v,keep,fresh}: keep = arts unlocked for
// good (a pre-wave-8 save keeps the twelve arts it already had), fresh = unlocks the player has not seen yet.
let artUnlockAll=false                       // tests and debugging: every art counts as unlocked
const artArsOld=['spirit','ribbon','quake','shade','thread','rhythm','goldbell','mark','myriad','vermilion','pillar','eclipse']
const artArsIds=raw=>Array.isArray(raw)?[...new Set(raw.filter(id=>typeof id==='string'))].slice(0,64):null
function artArsKeep(){
 if(typeof account!=='object'||!account)return []
 const a=account.arsenal||(account.arsenal={v:1,keep:null,fresh:[]})
 if(a.keep===null||!Array.isArray(a.keep)){
  let stored=false
  try{stored=!!localStorage.getItem(saveKey)}catch{}
  a.keep=stored?artArsOld.slice():[]
 }
 return a.keep
}
if(typeof metaExt==='function'){
 metaExt('arsenal',()=>({v:1,keep:null,fresh:[]}),raw=>({v:1,keep:artArsIds(raw?.keep),fresh:artArsIds(raw?.fresh)||[]}))
 artArsKeep()
}
const artArsMet=(u,s)=>(s.level||1)>=(u.level||1)&&(s.stars||1)>=(u.stars||1)
function artUnlocked(def){                   // def: an arts entry or a fusion
 const u=def&&def.unlock
 if(!u||artUnlockAll||def.hero===undefined||typeof account!=='object'||!account)return true
 if(artArsKeep().includes(def.id))return true
 const h=account.heroes&&account.heroes[def.hero]
 if(!h||!artArsMet(u,h))return false
 // A union also waits for the passives that awaken its parts (a ★4 hero below level 6 cannot awaken them yet).
 if(Array.isArray(def.needs))for(const w of def.needs){const pa=artArsAwakener(w);if(pa&&!artUnlocked(pa))return false}
 return true
}
const artArsAwakener=w=>{const a=arts[w];return a&&a.awaken&&arts[a.awaken.needs]||null}
function artUnlockText(def){
 const u=def&&def.unlock
 if(!u)return ''
 let t=u.stars?'★'+u.stars:'Hero level '+u.level
 if(Array.isArray(def.needs))for(const w of def.needs){
  const pa=artArsAwakener(w)
  if(pa&&pa.unlock&&!artUnlocked(pa)&&!artArsMet(pa.unlock,u)){const s=artUnlockText(pa);if(!t.includes(s))t+=' · '+s}
 }
 return t
}
const artArsUnion=def=>Array.isArray(def.needs)
function artArsSlot(def){
 if(def.signature)return 'Signature weapon'
 const u=def.unlock||{}
 if(artArsUnion(def))return u.stars?'Second union':u.level?'First union':'Union'
 if(def.kind==='passive')return 'Exclusive passive'
 return u.stars?'Third weapon':u.level?'Second weapon':'Weapon'
}
// Every art and union of hero i in arsenal order: signature, then by (stars||1)*100+(level||0).
function artArsenal(i){
 const key=d=>d.signature?-1:((d.unlock&&d.unlock.stars)||1)*100+((d.unlock&&d.unlock.level)||0)+(artArsUnion(d)?.5:0)
 const defs=Object.values(arts).filter(a=>a.hero===i&&a.kind!=='inscription').concat(fusions.filter(f=>f.hero===i))
 return defs.sort((a,b)=>key(a)-key(b)).map(def=>({def,slot:artArsSlot(def),open:artUnlocked(def)}))
}
// Defs of hero i that the step before → after ({level,stars}) unlocked (arts kept for good never count).
function artUnlocksBetween(i,before,after){
 const keep=artUnlockAll?[]:artArsKeep()
 return artArsenal(i).map(r=>r.def).filter(d=>d.unlock&&!keep.includes(d.id)&&!artArsMet(d.unlock,before)&&artArsMet(d.unlock,after))
}
// Remember unlocks the player has not seen yet (the Wanderers page marks them New once).
function artArsFresh(ids){
 if(typeof account!=='object'||!account||!account.arsenal)return
 const a=account.arsenal
 if(!Array.isArray(a.fresh))a.fresh=[]
 for(const id of ids)if(!a.fresh.includes(id))a.fresh.push(id)
 if(a.fresh.length>64)a.fresh.splice(0,a.fresh.length-64)
}
// The run's results: which arts the hero's new levels unlocked (bus 'end', bound at load below).
function artArsEnd(r){
 if(!r||typeof account!=='object'||!account||!account.heroes)return
 const h=account.heroes[r.hero]
 if(!h)return
 const news=artUnlocksBetween(r.hero,{level:r.levelBefore||h.level,stars:h.stars},{level:h.level,stars:h.stars})
 r.arsenalNew=news.map(d=>d.id)
 artArsFresh(r.arsenalNew)
}
// Name of an art or union id (for news lines).
const artArsName=id=>(arts[id]||fusions.find(f=>f.id===id)||{name:id}).name

// ---- Wave 8: extension points for artsx0-4.js (they load before game.js and register into these) ----
const artX={init:[],tick:[],dash:[],hit:[],kill:[],struck:[],ward:[],hurt:[],mul:[],held:[],auras:[]}
const artXBad=new Set()
function artXRun(list,a,b,c,d,e){
 for(let i=0;i<list.length;i++){
  const fn=list[i]
  if(artXBad.has(fn))continue
  try{fn(a,b,c,d,e)}catch(err){artXBad.add(fn);console.error('artX handler failed and is skipped from now on',err)}
 }
}
function artXMul(e,src){
 let m=1
 for(let i=0;i<artX.mul.length;i++){
  const fn=artX.mul[i]
  if(artXBad.has(fn))continue
  try{const v=fn(e,src);if(v>0&&v<1e3)m*=v}catch(err){artXBad.add(fn);console.error('artX mul failed and is skipped from now on',err)}
 }
 return m
}
// Slides a foe about `force` units toward (x,y); knock's own rules: bosses unmoved, elites half.
function artPull(e,x,y,force){const d=Math.hypot(e.x-x,e.y-y);if(d>e.r)knock(e,2*e.x-x,2*e.y-y,Math.min(force,d))}
// Sound class of an art or union for sound.js: blade blunt string ink fire bell paper wind, or ''.
function artSnd(id){return (arts[id]||artFusion(id)||{}).snd||''}
if(typeof addEventListener==='function')addEventListener('load',()=>{
 // Manuals registered by later files (artsx0-4.js) count as manuals too.
 manualIds.splice(0,manualIds.length,...Object.keys(arts).filter(id=>arts[id].manual))
 if(typeof gameOn!=='function')return
 const live=()=>artRun&&p&&p.weapons
 gameOn('hit',(e,dmg,crit,src)=>{if(artX.struck.length&&live())artXRun(artX.struck,e,dmg,crit,src)})
 gameOn('ward',()=>{if(artX.ward.length&&live())artXRun(artX.ward)})
 gameOn('hurt',dmg=>{if(artX.hurt.length&&live())artXRun(artX.hurt,dmg)})
 gameOn('end',artArsEnd)
})

// ---- Gaining arts ----
// Passive stat effects, applied once per level gained, as modifier lists (stats.js). An entry is a list, or
// lv=>list when the change depends on the new level. A passive with no stat change has an empty list; every passive
// needs an entry (extension files add theirs).
const artPassiveMods={
 fang:[['damage','+',2]],
 thunder:[['haste','+',.1]],
 rain:[['count','+',1]],
 dew:[['max','+',20]],
 mist:[['pickup','+',55]],
 giant:[['area','+',.1]],
 // Never below 0.4s (longer than Wind Step's 0.32s of invulnerability). Never slower than before, because the
 // recharge is never under 0.4s to begin with (buildHero, and every later change keeps the floor).
 swift:[['speed','+',10],['dashCd','*',.93],['dashCd','max',.4]],
 scholar:[['xpMul','+',.08]],
 seal:[['haste','+',.08]],
 iron:[['armor','+',5]],
 lotus:[],
 eye:[['crit','+',.05],['critDmg','+',.15]],
 // Every level helps: the table value, or 15% off a ward that already recharges faster (Black Tortoise).
 shield:lv=>[['wardCd','=',Math.round(Math.min(17-2*lv,(p.wardCd||99)*.85)*10)/10]],
 thread:lv=>lv%2?[['pierce','+',1]]:[['dmgMul','*',1.08]],
 rhythm:[],
 goldbell:[['armor','+',4]],
 mark:[]
}
// What a passive does beyond its numbers, right after them.
const artPassiveAfter={
 dew:()=>heal(45),
 shield:()=>{if(p.wardT>p.wardCd)p.wardT=p.wardCd}
}
function artPassiveGain(id,lv){
 const m=artPassiveMods[id]
 if(m===undefined)throw new Error('artPassiveGain: passive '+id+' has no entry in artPassiveMods')
 statApply(p,typeof m==='function'?m(lv):m,'passive:'+id+' '+lv)
 artPassiveAfter[id]?.(lv)
}
function artInit(hero){
 artRun=artFresh()
 const sig=Object.values(arts).find(a=>a.signature&&a.hero===hero.hero)
 hero.weapons=sig?{[sig.id]:Math.min(sig.max,Math.max(1,hero.sigStart||1))}:{}
 hero.passives={};hero.inscriptions={};hero.awake={};hero.fused={}
 if(sig){artRun.ws[sig.id]={t:0,n:0};markSeen(sig.id)}
 for(const id of hero.startWith||[])artGrant(id)
 artCheckAwaken()
 if(artX.init.length)artXRun(artX.init,hero)
}
function artGrant(id){
 if(!artRun||!p||!p.weapons)return false
 const f=artFusion(id)
 if(f)return artForge(f)
 if(!artCanGain(id))return false
 const a=arts[id],bag=p[artBags[a.kind]],lv=(bag[id]||0)+1
 bag[id]=lv
 if(a.kind==='passive')artPassiveGain(id,lv)
 if(a.kind==='weapon'&&!artRun.ws[id])artRun.ws[id]={t:0,n:0}
 markSeen(id)
 artCheckAwaken()
 return true
}
function artForge(f){
 if(!artForgeable(f))return false
 for(const w of f.needs){delete p.weapons[w];delete artRun.ws[w];artRun.consumed.add(w)}
 p.fused[f.id]=true;artRun.ws[f.id]={t:0,n:0}
 markSeen('fus:'+f.id)
 announce(f.name+' forged!');burst(p,280,f.color)
 artEmit('union',f.id)
 return true
}
function artCheckAwaken(){
 for(const id of Object.keys(p.weapons)){
  const a=arts[id]
  if(p.awake[id]||!a.awaken||p.weapons[id]<artAwakenAt(id)||!p.passives[a.awaken.needs])continue
  p.awake[id]=true
  announce(a.awaken.name+' awakened!');markSeen('awk:'+id);burst(p,220,a.color)
  artEmit('awaken',id)
 }
 for(const f of fusions)if(!artRun.told.has(f.id)&&artForgeable(f)&&artUnlocked(f)){
  artRun.told.add(f.id);toast('Union ready · <b>'+f.name+'</b>',f.color)
 }
}
function artBanish(id){
 if(artRun)artRun.banned.add(id)
}

// ---- The choice deck ----
// Owned arts and recipe pieces are favoured so a focused build can reach a union.
function artWeight(id){
 const a=arts[id],lv=artLevel(id)
 let w=lv?3:a.kind==='inscription'?1.2:a.hero!==undefined?1.6:1
 if(a.kind==='passive'&&artWaitingOn(id).length)w+=3
 if(a.kind==='weapon'&&a.awaken&&p.passives[a.awaken.needs])w+=lv?1.5:1
 if(a.kind==='weapon'&&lv&&fusions.some(f=>artForHero(f)&&artUnlocked(f)&&f.needs.includes(id)&&f.needs.some(o=>o!==id&&p.weapons[o])))w+=1.5
 return w
}
// Owned weapons, not yet awake, that a passive would awaken.
function artWaitingOn(passiveId){
 return Object.keys(p.weapons).filter(w=>!p.awake[w]&&arts[w].awaken?.needs===passiveId)
}
function artTag(a){
 if(a.hero!==undefined)return (typeof heroes!=='undefined'&&heroes[a.hero]?heroes[a.hero].name:'Hero')+' only'
 return a.manual?'Manual':''
}
function artHint(a,level){
 if(a.kind==='weapon'&&a.awaken){
  const need=arts[a.awaken.needs]
  if(p.awake[a.id])return 'Already awakened · '+a.awaken.name
  if(level>=artAwakenAt(a.id)&&p.passives[need.id])return 'Awakens into '+a.awaken.name+'!'
  return 'Awakens with '+need.name+' at level '+artAwakenAt(a.id)+(artUnlocked(need)?'':' ('+artUnlockText(need)+')')
 }
 if(a.kind==='passive'){
  const waiting=artWaitingOn(a.id)
  const now=waiting.filter(w=>p.weapons[w]>=artAwakenAt(w))
  if(now.length)return 'Awakens '+now.map(w=>arts[w].name).join(' and ')+' now!'
  if(waiting.length)return 'Catalyst for '+waiting.map(w=>arts[w].awaken.name).join(' and ')
 }
 return ''
}
function artCard(id){
 const a=arts[id],level=artLevel(id)+1
 return {id,kind:a.kind,name:a.name,glyph:a.glyph,color:a.color,desc:level===1?a.desc:a.levels[level-1],
  level,max:a.max,isNew:level===1,tag:artTag(a),hint:artHint(a,level),apply(){artGrant(id)}}
}
function artFusionCard(f){
 return {id:f.id,kind:'fusion',name:f.name,glyph:f.glyph,color:f.color,desc:f.desc,level:1,max:1,isNew:true,
  tag:'UNION',hint:f.needs.map(w=>arts[w].awaken.name).join(' + '),apply(){artForge(f)}}
}
const artBoonList=[
 {id:'ginseng',name:'Ginseng Root',glyph:'参',color:'#ff9a8a',desc:'Restore 30 health.',gain(){heal(30)}},
 {id:'pouch',name:'Jade Pouch',glyph:'玉',color:'#86dfbd',desc:'Gain 5 Jade.',gain(){if(run)run.jade+=5}},
 {id:'stone',name:'Spirit Stone',glyph:'◈',color:'#8fc8ff',desc:'Gain a Spirit Stone.',gain(){if(run&&run.loot)run.loot.stones++}}
]
function artBoons(n){
 return artBoonList.slice(0,Math.max(0,n)).map(b=>({id:b.id,kind:'boon',name:b.name,glyph:b.glyph,color:b.color,
  desc:b.desc,isNew:false,tag:'Boon',hint:'',apply(){b.gain()}}))
}
function artChoices(n=3){
 n=Math.max(1,Math.floor(n)||1)
 if(!artRun||!p||!p.weapons)return artBoons(n)
 const out=fusions.filter(f=>artForgeable(f)&&artUnlocked(f)&&!artRun.banned.has(f.id)&&!artWardBarred(f.id)).slice(0,n).map(artFusionCard)
 const pool=Object.keys(arts).filter(artOfferable).map(id=>({id,w:artWeight(id)}))
 while(out.length<n&&pool.length){
  let r=Math.random()*pool.reduce((s,o)=>s+o.w,0),i=0
  for(;i<pool.length-1;i++)if((r-=pool[i].w)<0)break
  out.push(artCard(pool.splice(i,1)[0].id))
 }
 return out.concat(artBoons(n-out.length))
}

// ---- Build summary ----
function artSummary(){
 if(!artRun||!p||!p.weapons)return {weapons:[],passives:[],inscriptions:[],recipes:[]}
 const entry=(id,level)=>{
  const a=arts[id],awake=!!p.awake?.[id]
  return {id,name:awake?a.awaken.name:a.name,glyph:a.glyph,color:a.color,level,max:a.max,awake,fused:false}
 }
 const list=o=>Object.entries(o).map(([id,level])=>entry(id,level))
 const weapons=list(p.weapons)
 for(const f of fusions)if(p.fused[f.id])
  weapons.push({id:f.id,name:f.name,glyph:f.glyph,color:f.color,level:1,max:1,awake:false,fused:true})
 return {weapons,passives:list(p.passives),inscriptions:list(p.inscriptions),recipes:artRecipes()}
}
// Awakening recipes for held weapons, then unions this hero can still reach.
function artRecipes(){
 const out=[]
 for(const id of Object.keys(p.weapons)){
  const a=arts[id],need=arts[a.awaken.needs],at=artAwakenAt(id)
  out.push({text:a.name+' '+Math.min(p.weapons[id],at)+'/'+at+' + '+need.name+(p.passives[need.id]?' ✓':'')+' → '+a.awaken.name,
   done:!!p.awake[id]})
 }
 for(const f of fusions){
  if(!artForHero(f))continue
  const names=f.needs.map(w=>arts[w].awaken.name)
  if(p.fused[f.id]){out.push({text:names.join(' + ')+' → '+f.name,done:true});continue}
  if(!artUnlocked(f)){if(f.needs.some(w=>p.weapons[w]))out.push({text:names.join(' + ')+' → sealed until '+artUnlockText(f).replace('Hero','hero'),done:false});continue}
  const reachable=w=>p.weapons[w]||!artRun.consumed.has(w)&&(!arts[w].manual||learned(w))
  if(!f.needs.some(w=>p.weapons[w])||!f.needs.every(reachable))continue
  out.push({text:f.needs.map((w,i)=>names[i]+(p.awake[w]?' ✓':'')).join(' + ')+' → '+f.name,done:false})
 }
 return out
}

// ---- Combat primitives ----
const artTau=Math.PI*2
const artDotOpts={proc:false,crit:false,quiet:true}
const artNoProc={proc:false}
// Thunder Verse arcs carry the crit of the hit they came from instead of rolling a second one.
const artArcOpts={proc:false,crit:false}
// Every arts.js hit goes through here: Assassin's Mark is applied, then game.js's hit().
// artRun.mark holds the Mark multiplier while hit() runs, so artOnHit can take it back out.
function artDeal(e,n,src,opts){
 if(!(e.hp>0))return 0
 const mark=p.passives.mark
 let m=mark&&(e.elite||e.boss||e.hp>=e.max*.7)?1+.08*mark:1
 if(artX.mul.length)m*=artXMul(e,src)
 // Exposed foes (e.fx.openT, a time stamp): every direct hit is critical; DoT ticks and Thunder arcs are not.
 const open=e.fx&&e.fx.openT>time&&opts!==artDotOpts&&opts!==artArcOpts
 const prev=artRun.mark
 artRun.mark=m
 try{return hit(e,n*m,open?Object.assign({src},opts,{crit:true}):opts?Object.assign({src},opts):{src})}
 finally{artRun.mark=prev}
}
// Base hit damage of a weapon: +25% for a five-star hero's awakened signature weapon.
function artBase(id){
 const a=arts[id]
 return p.damage*(a&&a.signature&&p.awake[id]&&p.stars>=5?1.25:1)
}
// Calls fn(e,d) for every living foe whose edge lies within r of (x,y); returns how many.
function artEach(x,y,r,fn){
 let n=0
 for(const e of foes){
  if(!(e.hp>0))continue
  const dx=e.x-x,dy=e.y-y,reach=r+e.r
  if(dx*dx+dy*dy<reach*reach){n++;fn(e,Math.sqrt(dx*dx+dy*dy))}
 }
 return n
}
function artNearest(x,y,maxD,skip){
 let best,bestD=maxD*maxD
 for(const e of foes){
  if(!(e.hp>0)||skip&&skip.has(e))continue
  const dx=e.x-x,dy=e.y-y,d=dx*dx+dy*dy
  if(d<bestD){bestD=d;best=e}
 }
 return best
}
// Up to n distinct random living foes within maxD of (x,y).
function artRandomFoes(x,y,maxD,n){
 const near=[]
 for(const e of foes){
  if(!(e.hp>0))continue
  const dx=e.x-x,dy=e.y-y
  if(dx*dx+dy*dy<maxD*maxD)near.push(e)
 }
 for(let i=0;i<Math.min(n,near.length);i++){
  const j=i+Math.floor(Math.random()*(near.length-i));[near[i],near[j]]=[near[j],near[i]]
 }
 return near.slice(0,n)
}
const artAngleTo=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x)
function artAngleDiff(a,b){
 const d=(b-a)%artTau
 return d>Math.PI?d-artTau:d<-Math.PI?d+artTau:d
}
// Is the foe inside a circular sector centred on angle `ang` with half-width `half`?
function artInArc(e,x,y,r,ang,half){
 const dx=e.x-x,dy=e.y-y,d=Math.hypot(dx,dy)
 if(d>r+e.r)return false
 return d<e.r||Math.abs(artAngleDiff(ang,Math.atan2(dy,dx)))<=half+Math.asin(Math.min(1,e.r/d))
}
// Every living foe touching the segment from (x,y) along `ang` for `len`, `width` wide.
function artEachInLine(x,y,ang,len,width,fn){
 const ux=Math.cos(ang),uy=Math.sin(ang)
 for(const e of foes){
  if(!(e.hp>0))continue
  const dx=e.x-x,dy=e.y-y,along=dx*ux+dy*uy
  if(along<-e.r||along>len+e.r)continue
  if(Math.abs(dx*uy-dy*ux)<width/2+e.r)fn(e)
 }
}
// A per-foe cooldown so orbiting blades and auras do not hit the same foe every frame.
function artCooled(e,key,cd){
 const fx=e.fx||(e.fx={}),cds=fx.cd||(fx.cd={})
 if(cds[key]>time)return false
 cds[key]=time+cd
 return true
}
// Damage every foe within r; `each(e)` runs after each hit. Returns the number of foes struck.
function artBlast(x,y,r,dmg,src,each,opts){
 if(typeof terStrike==='function')terStrike(x,y,r,dmg)   // terrain.js: breakables in the blast
 return artEach(x,y,r,e=>{artDeal(e,dmg,src,opts);if(each&&e.hp>0)each(e)})
}

// Projectiles: {x,y,a (angle),v (speed),life,r,dmg,src,pierce (extra foes; Infinity = all),look,...}
// Optional: steer(s,dt), onHit(s,e), boom(s,e) (explodes instead of hitting), lob+land(s) (no contact),
// crit (extra crit chance).
function artShoot(s){
 if(artRun.shots.length>=artCaps.shots)return null
 const gale=1+.15*(p.inscriptions.gale||0)
 // A lob lands when its flight time runs out, so speeding it up would carry it past its target.
 if(!s.lob)s.v*=gale
 s.r=(s.r||10)*gale;s.age=0;s.pierce=s.pierce||0;s.hits=s.hits||new Set()
 artRun.shots.push(s)
 return s
}
function artStepShot(s,dt){
 s.age+=dt;s.life-=dt
 if(s.steer)s.steer(s,dt)
 if(s.life<=0&&!s.lob)return
 s.x+=Math.cos(s.a)*s.v*dt;s.y+=Math.sin(s.a)*s.v*dt
 if(s.lob){if(s.life<=0)s.land(s);return}
 if(typeof terShot==='function')terShot(s)   // terrain.js: breakables the shot crosses (once each)
 for(const e of foes){
  // Cheapest rejection first: most foes are out of reach; the Set lookup only for those in reach.
  if(!(e.hp>0))continue
  const dx=e.x-s.x,dy=e.y-s.y,reach=e.r+s.r
  if(dx*dx+dy*dy>=reach*reach||s.hits.has(e))continue
  s.hits.add(e)
  if(s.boom){s.boom(s,e);s.life=0;return}
  // s.crit: extra crit chance for this projectile (shadow clones roll their own crits).
  artDeal(e,s.dmg,s.src,s.crit?{crit:Math.random()<Math.min(.9,p.crit+s.crit)}:undefined)
  if(s.onHit)s.onHit(s,e)
  if(s.pierce--<=0){s.life=0;return}
 }
}
// Steering: fly out for s.out seconds, then home back to the player (fan petals, returning swords).
function artReturning(s){
 if(!s.back&&s.age>=s.out){s.back=true;s.hits.clear();s.dmg*=s.backMul||1}
 if(!s.back)return
 s.a=artAngleTo(s,p)
 if(Math.abs(p.x-s.x)<20&&Math.abs(p.y-s.y)<20)s.life=0
}
// Steering: turn toward s.target (re-acquired when it dies) at s.turn radians per second.
function artHoming(s,dt){
 if(!(s.target&&s.target.hp>0))s.target=artNearest(s.x,s.y,420)
 if(!s.target)return
 const d=artAngleDiff(s.a,artAngleTo(s,s.target)),step=s.turn*dt
 s.a+=Math.max(-step,Math.min(step,d))
}
// Lobbed projectile that flies to (tx,ty) in `flight` seconds and calls land(s) there.
function artLob(x,y,tx,ty,flight,o){
 return artShoot(Object.assign({x,y,a:Math.atan2(ty-y,tx-x),v:Math.hypot(tx-x,ty-y)/flight,life:flight,lob:true,flight},o))
}

// Ground zones: {x,y,r,life,every,dmg,src,look,color, burn (dps ignited on foes inside), slow (seconds of slow
// on foes struck), onTick(z)}
function artZone(z){
 const Z=artRun.zones
 if(Z.length>=artCaps.zones){
  // At the cap the oldest short-lived zone goes; zones marked keep (union seas, loop fire) outlive trail dots.
  let i=0
  while(i<Z.length&&Z[i].keep)i++
  Z.splice(i<Z.length?i:0,1)
 }
 z.max=z.life;z.tick=z.tick||.1
 artRun.zones.push(z)
 return z
}
function artStepZone(z,dt){
 z.life-=dt;z.tick-=dt
 if(z.tick>0||z.life<=0)return
 z.tick+=z.every
 // Overlapping zones of the same kind do not stack: each foe is struck once per interval per kind.
 artEach(z.x,z.y,z.r,e=>{
  if(!artCooled(e,z.look,z.every*.9))return
  artDeal(e,z.dmg,z.src,artDotOpts)
  if(z.burn&&e.hp>0)artIgnite(e,z.burn,2,z.src,z.spread)
  if(z.slow&&e.hp>0)foeAfflict(e,'slow',z.slow)
 })
 if(z.onTick)z.onTick(z)
}
// Delayed strikes (echo sweeps, aftershocks, second thrusts).
function artLater(t,fn){
 if(artRun.later.length<artCaps.later)artRun.later.push({t,fn})
}
// Short-lived visuals: {look,x,y,life,...}; drawn by artLooks.
function artVfx(f){
 if(artRun.vfx.length>=artCaps.vfx)return
 f.max=f.life
 artRun.vfx.push(f)
}

// ---- Status effects (all kept in e.fx) ----
// Afflicted foes are tracked in artRun.sick so only they are visited each tick.
function artAfflict(e){
 if(!e.fx)e.fx={}
 if(artRun.sick.has(e))return true
 if(artRun.sick.size>=artCaps.sick)return false
 artRun.sick.add(e)
 return true
}
function artIgnite(e,dps,dur,src,spread){
 if(!artAfflict(e))return
 const fx=e.fx
 if(!(fx.burnT>0)||dps>=fx.burn){fx.burn=dps;fx.burnSrc=src}
 fx.burnT=Math.max(fx.burnT||0,dur)
 if(spread)fx.spread=spread
}
// Venom stacks and freezing both raise the damage a foe takes through e.fx.vuln (read by hit()).
function artVuln(e){
 const fx=e.fx,venom=fx.psnT>0?fx.psn*(p.inscriptions.venom>=3?.03:.02):0,ice=fx.iceT>0&&p.inscriptions.frost>=3?.2:0
 if(venom||ice)fx.vuln=(1+venom)*(1+ice);else delete fx.vuln
}
function artStepSick(dt){
 for(const e of artRun.sick){
  const fx=e.fx
  if(!(e.hp>0)||e.dead){artRun.sick.delete(e);continue}
  let live=false,ended=0
  // Clamp the last frame to the time left so a status deals exactly its stated total.
  if(fx.burnT>0){fx.burnAcc=(fx.burnAcc||0)+fx.burn*Math.min(dt,fx.burnT);fx.burnT-=dt;live=true;if(fx.burnT<=0){fx.spread=0;ended|=1}}
  if(fx.psnT>0){
   fx.psnAcc=(fx.psnAcc||0)+fx.psn*p.damage*.1*Math.min(dt,fx.psnT);fx.psnT-=dt;live=true
   if(fx.psnT<=0){fx.psn=0;artVuln(e);ended|=2}
  }
  if(fx.vipT>0){fx.vipAcc=(fx.vipAcc||0)+fx.vip*Math.min(dt,fx.vipT);fx.vipT-=dt;live=true;if(fx.vipT<=0)ended|=4}
  if(fx.iceT>0){fx.iceT-=dt;live=true;if(fx.iceT<=0)artVuln(e)}
  if(fx.chillT>0){fx.chillT-=dt;live=true}
  if((fx.dotT=(fx.dotT||0)-dt)<=0){fx.dotT=.5;artFlushDots(e,1)}
  // A status that just ran out pays its tail now, even while other statuses keep the foe tracked.
  if(ended)artFlushDots(e,.05,ended)
  // Pay out what is still pending before the foe stops being tracked, so no status loses its tail.
  // (Crumbs under .05 are rounding residue: hit() would turn them into a whole point of damage.)
  if(!live){artFlushDots(e,.05);fx.burnAcc=fx.psnAcc=fx.vipAcc=0;artRun.sick.delete(e)}
 }
}
// Deals the damage that burn, poison and Viper Venom have built up (amounts of at least `min`).
// `which` picks the statuses to pay: 1 burn, 2 poison, 4 Viper Venom (default all).
function artFlushDots(e,min,which=7){
 const fx=e.fx
 if(which&1&&fx.burnAcc>=min&&e.hp>0){artDeal(e,fx.burnAcc,fx.burnSrc||'flame',artDotOpts);fx.burnAcc=0}
 if(which&2&&fx.psnAcc>=min&&e.hp>0){artDeal(e,fx.psnAcc,'venom',artDotOpts);fx.psnAcc=0}
 if(which&4&&fx.vipAcc>=min&&e.hp>0){artDeal(e,fx.vipAcc,'daggers',artDotOpts);fx.vipAcc=0}
}

// ---- Inscriptions (on every proc hit) ----
// base: the hit's damage before damage%, vulnerability and the Mark (artOnHit), since the burn ticks and
// arcs it starts go through artDeal/hit() and get those again.
function artInscribe(e,base){
 const ins=p.inscriptions,fx=e.fx,alive=e.hp>0
 if(ins.flame&&alive)artIgnite(e,base*[0,.3,.45,.6][ins.flame],ins.flame>=3?3:2,'flame')
 if(ins.frost&&alive&&artAfflict(e)){
  foeAfflict(e,'slow',1+.5*ins.frost);fx.chillT=Math.max(fx.chillT||0,1+.5*ins.frost)
  if(!e.boss&&!(fx.thaw>time)&&Math.random()<[0,.04,.07,.1][ins.frost]){
   foeAfflict(e,'stun',1);fx.iceT=1;fx.thaw=time+3;artVuln(e)
  }
 }
 if(ins.venom&&alive&&artAfflict(e)){
  fx.psn=Math.min([0,5,8,12][ins.venom],(fx.psnT>0?fx.psn:0)+1);fx.psnT=3;artVuln(e)
 }
 if(ins.gale&&alive&&artCooled(e,'gale',.35))knock(e,p.x,p.y,30+25*ins.gale)
 if(ins.volt&&artRun.volts>0&&Math.random()<[0,.1,.15,.2][ins.volt]){
  artRun.volts--
  artChain(e,ins.volt+1,base*(ins.volt>=3?.7:.5),'volt',undefined,artArcOpts)
 }
}
// Lightning that leaps from foe to foe.
function artChain(from,n,dmg,src,color='#f4e06a',opts=artNoProc){
 const struck=new Set([from])
 let at=from
 for(let i=0;i<n;i++){
  const next=artNearest(at.x,at.y,180,struck)
  if(!next)break
  struck.add(next)
  artVfx({look:'chain',x:at.x,y:at.y,x2:next.x,y2:next.y,life:.2,color})
  artDeal(next,dmg,src,opts)
  at=next
 }
}

// ---- Public API: combat hooks ----
function artOnHit(e,dmg,crit,src){
 if(!artRun||!p||!p.inscriptions)return
 if(!e.fx)e.fx={}
 // dmg already includes damage%, the crit, e.fx.vuln and the Mark. Read vuln before artInscribe changes it.
 const base=dmg/(Math.max(.1,p.dmgMul)*(e.fx.vuln||1)*(artRun.mark||1))
 artInscribe(e,base)
 // Gu Feng's Viper Venom (three stars): crits poison for 60% more over 2 seconds.
 if(crit&&p.hero===3&&p.stars>=3&&e.hp>0&&artAfflict(e)){e.fx.vip=base*.3;e.fx.vipT=2}
 // Ring Song: a critical cleave lights a second ring (read by the Nine-Ring Broadsword kit).
 if(crit&&(src==='ringdao'||src==='gallop'||src==='gate'))artRun.ringCrit=true
 if(artX.hit.length)artXRun(artX.hit,e,dmg,crit,src,base)
}
function artOnKill(e,crit,src){
 if(!artRun||!p||!p.passives)return
 if(crit&&artFlag('ghost'))p.cool-=.3
 if(p.passives.lotus&&Math.random()<.05*p.passives.lotus)heal(2)
 const spread=e.fx&&e.fx.burnT>0&&e.fx.spread
 if(spread)artSpreadFire(e,spread)
 if(artX.kill.length)artXRun(artX.kill,e,crit,src)
}
function artOnDash(){
 if(!artRun||!p||!p.passives)return
 if(p.passives.rhythm)artRun.flow=1
 const shade=artRun.ws.shade
 if(shade&&p.weapons.shade)artShadeVolley(shade,p.weapons.shade,!!p.awake.shade)
 if(p.weapons.ringdao)artRingDash()
 if(p.weapons.brush&&p.hero===5&&p.stars>=3)artFinalStroke()
 if(artX.dash.length)artXRun(artX.dash)
}
function artTick(dt){
 if(!artRun||!p||!p.weapons)return
 artRun.volts=6
 artRhythm(dt)
 if(artX.tick.length)artXRun(artX.tick,dt)
 // 'fire' (at most once per weapon per tick): a kit fired when it raised its cooldown w.t this tick, or set
 // w.fire=true (for attacks on another timer: clone volleys, flung hammers).
 for(const id of Object.keys(p.weapons)){
  if(!artKits[id])continue
  const w=artRun.ws[id]||(artRun.ws[id]={t:0,n:0}),t0=w.t
  artKits[id](w,p.weapons[id],dt,!!p.awake[id])
  if(w.t>t0||w.fire){w.fire=false;artEmit('fire',id)}
 }
 for(const id of Object.keys(p.fused)){
  if(!artUnions[id])continue
  const w=artRun.ws[id]||(artRun.ws[id]={t:0,n:0}),t0=w.t
  artUnions[id](w,dt)
  if(w.t>t0||w.fire){w.fire=false;artEmit('fire',id)}
 }
 if(p.passives.goldbell)artGoldBell()
 for(const s of artRun.shots)artStepShot(s,dt)
 artKeep(artRun.shots)
 // Zones made while stepping wait for the next tick: a snapshot of the zones at the start is stepped (artZone may
 // splice the live list at the cap), in a reused array instead of a new copy per tick.
 const zs=artZoneNow;let zn=0
 for(const z of artRun.zones)zs[zn++]=z
 for(let i=0;i<zn;i++){const z=zs[i];zs[i]=null;artStepZone(z,dt)}
 artKeep(artRun.zones)
 artStepLater(dt)
 artStepSick(dt)
 for(const f of artRun.vfx)f.life-=dt
 artKeep(artRun.vfx)
}
// In-place filter (no new array per tick): keeps, in order, the items whose life is above 0. arts.js has its own
// (game.js has runKeep) so that this file still runs in the test harnesses that load it without game.js.
function artKeep(list){
 let n=0
 for(let i=0;i<list.length;i++){const x=list[i];if(x.life>0)list[n++]=x}
 list.length=n
}
// Delayed calls: the due ones leave the list first, then run in order (a call may queue new ones for later ticks).
const artDueNow=[],artZoneNow=[]
function artStepLater(dt){
 const L=artRun.later,due=artDueNow
 let n=0,d=0
 for(let i=0;i<L.length;i++){const l=L[i];if((l.t-=dt)>0)L[n++]=l;else due[d++]=l}
 L.length=n
 for(let i=0;i<d;i++){const l=due[i];due[i]=null;l.fn()}
}
// Dancer's Rhythm: haste builds over 1.5s of movement and fades over 1s of standing still.
function artRhythm(dt){
 const lv=p.passives.rhythm
 if(!lv)return
 artRun.flow=Math.max(0,Math.min(1,artRun.flow+(p.moving?dt/1.5:-dt)))
 const bonus=.06*lv*artRun.flow
 p.haste+=bonus-artRun.flowHaste
 artRun.flowHaste=bonus
}
// Golden Bell Body: foes pressing against you take reflected damage twice a second.
function artGoldBell(){
 const lv=p.passives.goldbell,dmg=p.damage*(.6+.3*lv)
 artEach(p.x,p.y,22,e=>{
  if(!artCooled(e,'goldbell',.5))return
  artDeal(e,dmg,'goldbell',artNoProc)
  artVfx({look:'goldbell',x:p.x,y:p.y,a:artAngleTo(p,e),life:.3})
 })
}

// ---- Weapon kits: artKits[id](state, level, dt, awake) ----
// state.t is the weapon's own cooldown; most kits wait at 0 until a foe is in range.
function artDue(w,dt){
 w.t-=dt
 if(w.t>0)return false
 w.t=0
 return true
}
function artAny(x,y,r){
 for(const e of foes){
  if(!(e.hp>0))continue
  const dx=e.x-x,dy=e.y-y,reach=r+e.r
  if(dx*dx+dy*dy<reach*reach)return true
 }
 return false
}
function artLineHas(ang,len,width){
 let found=false
 artEachInLine(p.x,p.y,ang,len,width,()=>{found=true})
 return found
}
// `count` projectiles fanned around angle a, `gap` radians apart, from (from.x, from.y).
function artVolley(from,a,count,gap,o){
 for(let i=0;i<count;i++){
  const off=Math.ceil(i/2)*(i%2?1:-1)*gap
  artShoot(Object.assign({x:from.x,y:from.y,a:a+off},o))
 }
}
const artStep=(lv,steps)=>steps[lv]

const artKits={
 sword(w,lv,dt,awake){
  if(!artDue(w,dt))return
  const target=artNearest(p.x,p.y,560)
  if(!target)return
  w.t=.49/(p.haste*(lv>=5?1.15:1))
  const dmg=artBase('sword')*(lv>=2?1.2:1),pierce=2+(lv>=4?2:0)+p.pierce,a=artAngleTo(p,target)
  artVolley(p,a,1+(lv>=3)+p.count,.16,{v:580,life:1.3,r:10,dmg,src:'sword',pierce,look:'blade'})
  if(awake)artVolley(p,a,5,.28,{v:640,life:1.1,r:11,dmg:dmg*.6,src:'sword',pierce,look:'heaven'})
  // Lin Yue's Thousand Blades (three stars): every fourth strike adds a ring of eight blades.
  if(p.hero===0&&p.stars>=3&&++w.n%4===0)
   for(let j=0;j<8;j++)artShoot({x:p.x,y:p.y,a:j*Math.PI/4,v:580,life:.9,r:10,dmg,src:'sword',pierce,look:'blade'})
 },
 fan(w,lv,dt,awake){
  if(!artDue(w,dt))return
  const target=artNearest(p.x,p.y,520)
  if(!target)return
  w.t=.68/(p.haste*(lv>=5?1.15:1))
  artVolley(p,artAngleTo(p,target),3+(lv>=3)+p.count,.32,{v:580,life:2.4,r:11,src:'fan',pierce:Infinity,
   dmg:artBase('fan')*artStep(lv,[0,1,1.2,1.2,1.4,1.4]),out:lv>=4?.56:.46,backMul:artFlag('fanReturn')?1.3:1,
   steer:artReturning,onHit:artPetalHit,bursts:awake?3:0,look:awake?'bloom':'petal'})
 },
 staff(w,lv,dt,awake){
  if(!artDue(w,dt))return
  const reach=154*p.area*(lv>=3?1.15:1)
  if(!artAny(p.x,p.y,reach))return
  w.t=.72/(p.haste*(lv>=5?1.15:1))
  const dmg=(artBase('staff')+8+3*p.count)*artStep(lv,[0,1,1.2,1.2,1.4,1.4]),push=lv>=4?45:0
  // Shen Wu's Quaking Step (three stars): every third sweep stuns.
  const stun=p.hero===2&&p.stars>=3&&++w.n%3===0
  artSweep(reach,dmg,stun,push,'sweep')
  if(awake)artLater(.25,()=>artSweep(reach*1.5,dmg,false,push+30,'wheel'))
 },
 daggers(w,lv,dt,awake){
  if(!artDue(w,dt))return
  const target=artNearest(p.x,p.y,lv>=4?420:360)
  if(!target)return
  w.t=.3/(p.haste*(lv>=5?1.15:1))
  const dmg=artDaggerDmg(lv)
  artDaggers(p,artAngleTo(p,target),(awake?5:2+(lv>=3))+p.count,dmg,lv>=4?.7:.55,awake?1:0,'daggers',awake?'lotus':'dagger',0)
  artShadeEcho()
 },
 guqin(w,lv,dt,awake){
  // Standing still for half a second plays 30% faster (and heals with Still Water).
  const mx=p.x-(w.px??p.x),my=p.y-(w.py??p.y)
  w.px=p.x;w.py=p.y
  w.still=mx*mx+my*my<.25?(w.still||0)+dt:0
  const still=w.still>=.5||artRun.calm>0
  // p.hp>0: a hit that empties her health earlier in the same tick must not be undone (it made her unkillable).
  if(still&&artFlag('qinStill')&&p.hp>0)p.hp=Math.min(p.max,p.hp+dt*artTune('heal'))
  if(!artDue(w,dt))return
  const target=artNearest(p.x,p.y,300*p.area)
  if(!target)return
  w.t=.8/(p.haste*(lv>=5?1.15:1)*(still?1.3:1))
  // Su Wanqing's Mountain Echo (three stars): every fourth note flies back to her.
  const echo=p.hero===4&&p.stars>=3&&++w.n%4===0,life=lv>=4?.85:.7
  const dmg=artBase('guqin')*1.3*artStep(lv,[0,1,1.2,1.2,1.4,1.4])
  artVolley(p,artAngleTo(p,target),Math.min(6,1+(lv>=3)+p.count),.35,{v:400,life:echo?life+.8:life,r:16,grow:80,
   dmg,src:'guqin',pierce:Infinity,look:'wave',out:.55,backMul:.6,steer:echo?artWaveEcho:artWaveGrow,onHit:artWavePush})
  if(awake&&(w.m=(w.m||0)+1)%3===0)artQinRings(p.x,p.y,dmg*1.2)
 },
 brush(w,lv,dt,awake){
  // The trail: one ink dot every 20 units walked (17 at level 5); each bursts after a 0.4s fuse.
  if(w.px===undefined){w.px=p.x;w.py=p.y;w.d=0;w.still=0;w.heavy=0}
  const mx=p.x-w.px,my=p.y-w.py,moved=Math.sqrt(mx*mx+my*my)
  w.px=p.x;w.py=p.y;w.heavy-=dt
  const due=artDue(w,dt)
  if(moved>240){w.d=0;return}
  // While Final Stroke's heavy line is fresh, it replaces the ordinary trail.
  if(moved>.5&&w.heavy<=0){
   w.d+=moved
   const gap=lv>=5?17:20
   while(w.d>=gap){
    w.d-=gap
    const k=w.d/moved
    artInkDot(p.x-mx*k,p.y-my*k,lv,awake,false)
   }
  }
  // Flick ink at the nearest foe: every 0.7s, twice as often after 0.2s standing still.
  w.still=moved>.5?0:w.still+dt
  if(!due)return
  const target=artNearest(p.x,p.y,320)
  if(!target)return
  w.t=(w.still>=.2?.35:.7)/(p.haste*(lv>=5?1.15:1))
  artInkFlick(p,target,1+p.count,artBase('brush')*1.4*artStep(lv,[0,1,1.2,1.2,1.4,1.4]),awake)
 },
 ringdao(w,lv,dt,awake){
  if(w.rings===undefined)w.rings=0
  if(!artDue(w,dt))return
  const reach=130*p.area*(lv>=3?1.15:1),target=artNearest(p.x,p.y,reach)
  if(!target)return
  w.t=.95/(p.haste*(lv>=5?1.15:1))
  const dmg=artRingDmg(lv)
  // With every ring lit, the next strike is the roar: a stunning spin all around.
  if(w.rings>=(awake?6:9)){artRingRoar(w,reach,dmg);return}
  const a=artAngleTo(p,target),half=(lv>=3?85:70)*Math.PI/180,push=lv>=4?55:30
  artRun.ringCrit=false
  let n=0
  for(const e of foes){
   if(!(e.hp>0)||!artInArc(e,p.x,p.y,reach,a,half))continue
   n++;artDeal(e,dmg,'ringdao')
   if(e.hp>0)knock(e,p.x,p.y,push)
  }
  if(n)w.rings=Math.min(9,w.rings+1+(artRun.ringCrit&&artFlag('ringCrit')?1:0))
  artVfx({look:'cleave',x:p.x,y:p.y,a,half,r:reach,life:.2,follow:true})
  if(awake)artShoot({x:p.x,y:p.y,a,v:520,life:.5,r:22,dmg:dmg*.8,src:'ringdao',pierce:Infinity,look:'crescent'})
 },
 spirit(w,lv,dt,awake){
  const dmg=artBase('spirit')*1.8*artStep(lv,[0,1,1.25,1.25,1.25,1.5])
  artSpiritSwords(w,dt,awake?3:lv>=4?2:1,dmg,1.5*(lv>=3?.8:1),300*(lv>=5?1.25:1),'spirit')
 },
 ribbon(w,lv,dt,awake){
  if(!artDue(w,dt))return
  const reach=170*p.area*(lv>=3?1.15:1),half=awake?Math.PI:(lv>=3?80:60)*Math.PI/180,ang=Math.atan2(p.dy,p.dx)
  const inArc=a=>foes.some(e=>e.hp>0&&artInArc(e,p.x,p.y,reach,a,half))
  const back=lv>=4&&!awake
  if(!inArc(ang)&&!(back&&inArc(ang+Math.PI)))return
  w.t=1.3/(p.haste*(lv>=5?1.2:1))
  const dmg=artBase('ribbon')*1.3*artStep(lv,[0,1,1.25,1.25,1.25,1.5])*(awake?1.3:1)
  artLash(ang,reach,half,dmg,awake)
  if(back)artLater(.16,()=>artLash(ang+Math.PI,reach,half,dmg,false))
  if(awake)for(let k=0;k<5;k++){
   const a=Math.random()*artTau,d=reach*(.35+Math.random()*.55)
   artZone({x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d,r:32*p.area,life:2.5,every:.5,dmg:dmg*.25,src:'ribbon',look:'petals',spin:a})
  }
 },
 quake(w,lv,dt,awake){
  if(!artDue(w,dt))return
  const R=140*p.area*(lv>=3?1.2:1)
  if(!artAny(p.x,p.y,R))return
  w.t=2.5*(lv>=4?.85:1)/p.haste
  const dmg=artBase('quake')*1.6*artStep(lv,[0,1,1.25,1.25,1.25,1.55]),stun=lv>=4?.6:.3,x=p.x,y=p.y
  artStomp(x,y,R,dmg,stun,110,'quake',awake?'collapse':'stomp')
  if(!awake)return
  const turn=Math.random()*artTau
  for(let k=0;k<5;k++){
   const a=turn+k*artTau/5,px=x+Math.cos(a)*R*.95,py=y+Math.sin(a)*R*.95
   artBlast(px,py,55*p.area,dmg*.7,'quake',e=>{foeAfflict(e,'stun',stun)})
   artVfx({look:'peak',x:px,y:py,r:55*p.area,life:.7})
  }
  artLater(.35,()=>artStomp(x,y,R*1.35,dmg*.45,stun*.5,80,'quake','after'))
  artLater(.7,()=>artStomp(x,y,R*1.7,dmg*.45,stun*.5,80,'quake','after'))
 },
 shade(w,lv,dt,awake){
  artShadeFollow(w,dt,awake?2:1)
  // Without Twin Daggers to echo, the clone throws on its own.
  if(!p.weapons.daggers&&artDue(w,dt)&&artAny(p.x,p.y,380)){w.t=.45/p.haste;artShadeVolley(w,lv,awake)}
 },
 bell(w,lv,dt,awake){
  if(!artDue(w,dt))return
  w.t=(lv>=5?1.7:2)/p.haste
  const r=155*p.area*(lv>=3?1.15:1)*(awake?1.5:1)
  artBlast(p.x,p.y,r,artBase('bell')*1.6*artStep(lv,[0,1,1.3,1.3,1.7,1.7])*(awake?1.2:1),'bell')
  artVfx({look:awake?'chime':'bell',x:p.x,y:p.y,r,life:.6,follow:true})
  if(awake){heal(3);artPullQi(450)}
 },
 knives(w,lv,dt,awake){
  if(awake)artBladeRing(w,dt,4,88*p.area,3.2,artBase('knives')*.7,'knives')
  if(!artDue(w,dt))return
  const n=artStep(lv,[0,2,3,3,4,4])+p.count,targets=artRandomFoes(p.x,p.y,480,n)
  if(!targets.length)return
  w.t=1/p.haste
  const dmg=artBase('knives')*.7*(lv>=3?1.25:1)
  for(let i=0;i<n;i++)artShoot({x:p.x,y:p.y,a:artAngleTo(p,targets[i%targets.length])+(i>=targets.length?(Math.random()-.5)*.3:0),
   v:680,life:.8,r:9,dmg,src:'knives',pierce:(lv>=5)+p.pierce,look:'knife'})
 },
 palm(w,lv,dt,awake){
  if(!artDue(w,dt))return
  const targets=artRandomFoes(p.x,p.y,520,artStep(lv,[0,2,2,3,3,3])+(awake?2:0))
  if(!targets.length)return
  w.t=(lv>=5?2.1:2.5)*(awake?.5:1)/p.haste
  const dmg=artBase('palm')*2.5*artStep(lv,[0,1,1.2,1.2,1.4,1.4])*(awake?.7:1)
  for(const e of targets){
   artVfx({look:awake?'heavens':'bolt',x:e.x,y:e.y,life:.32,seed:Math.random()*99})
   artDeal(e,dmg,'palm')
  }
 },
 gourd(w,lv,dt,awake){
  if(!artDue(w,dt))return
  const n=1+(lv>=3)+p.count,targets=artRandomFoes(p.x,p.y,420,n)
  if(!targets.length)return
  w.t=2.4/p.haste
  const base=artBase('gourd')*artStep(lv,[0,1,1.2,1.2,1.2,1.45])
  const pool={r:70*p.area*(lv>=4?1.25:1)*(awake?1.4:1),life:lv>=2?4:3,dmg:base*.35,splash:base*.8,awake}
  for(let i=0;i<n;i++){
   const e=targets[i%targets.length],spare=i>=targets.length?45:0
   artLob(p.x,p.y,e.x+(Math.random()-.5)*2*spare,e.y+(Math.random()-.5)*2*spare,.55,{r:8,dmg:0,src:'gourd',look:'gourd',pool,land:artGourdLand})
  }
 },
 spear(w,lv,dt,awake){
  if(!artDue(w,dt))return
  const len=230*p.area*(lv>=3?1.25:1),ang=artSpearAim(len,awake)
  if(ang===null)return
  w.t=1.5/p.haste
  const dmg=artBase('spear')*1.8*artStep(lv,[0,1,1.2,1.2,1.2,1.45])
  artThrust(ang,len,dmg,awake)
  if(lv>=4)artLater(.16,()=>artThrust(ang,len,dmg*.6,awake))
  if(awake)artShoot({x:p.x,y:p.y,a:ang,v:520,life:1.1,r:30*p.area,dmg:dmg*.8,src:'spear',pierce:Infinity,look:'dragon'})
 },
 talisman(w,lv,dt,awake){
  if(!artDue(w,dt))return
  const n=2+(lv>=3)+p.count,targets=artRandomFoes(p.x,p.y,450,n)
  if(!targets.length)return
  w.t=1.6/p.haste
  const dmg=artBase('talisman')*.9*artStep(lv,[0,1,1.2,1.2,1.2,1.45]),blast=55*p.area*(lv>=4?1.3:1)
  for(let i=0;i<n;i++){
   const e=targets[i%targets.length]
   artShoot({x:p.x,y:p.y,a:artAngleTo(p,e)+(Math.random()-.5)*1.6,v:330,life:2.4,r:11,dmg,src:'talisman',
    target:e,turn:5,steer:artHoming,boom:artTalismanBoom,blast,sigil:awake,look:awake?'sunseal':'talisman'})
  }
 },
 hammer(w,lv,dt,awake){
  const dmg=artBase('hammer')*1.8*artStep(lv,[0,1,1.2,1.2,1.2,1.45])
  const heads=artHammers(w,dt,awake?2:1,115*p.area,2.6*(lv>=3?1.25:1),18*(lv>=4?1.3:1),dmg,160*(lv>=4?1.4:1),'hammer',2.2*(lv>=3?.8:1))
  // Falling Star: every 3 seconds both hammers slam down where they are.
  if(awake&&artDue(w,dt)&&heads.some(h=>artAny(h.x,h.y,90*p.area))){
   w.t=3/p.haste
   for(const h of heads){
    artBlast(h.x,h.y,90*p.area,dmg*1.3,'hammer',e=>{foeAfflict(e,'stun',.4)})
    artVfx({look:'meteor',x:h.x,y:h.y,r:90*p.area,life:.45})
   }
  }
 }
}

// Shared weapon behaviours
function artPetalHit(s,e){
 // Mei Lan's Crimson Wind (three stars): petals slow the foes they cut.
 if(p.hero===1&&p.stars>=3)foeAfflict(e,'slow',1.5)
 if(!s.back||s.bursts<=0)return
 s.bursts--
 const r=76*p.area
 artBlast(e.x,e.y,r,s.dmg*.65,s.src)
 artVfx({look:'bloomBurst',x:e.x,y:e.y,r,life:.35})
}
// Pine-Wind Guqin: a sound wave's hit circle widens as it flies (14 -> about 70 units).
function artWaveGrow(s,dt){s.r+=s.grow*dt}
// A sound wave nudges the foes it passes through away from Su Wanqing (never toward her on an echo's return).
function artWavePush(s,e){
 if(e.hp>0&&!s.back)knock(e,p.x,p.y,30)
}
// Mountain Echo: the wave widens on the way out, then flies home through the crowd.
function artWaveEcho(s,dt){
 if(!s.back)s.r+=s.grow*dt
 artReturning(s)
}
// Flowing Water: four rings race outward from (x,y), 0.1s apart; each strikes only its own band.
function artQinRings(x,y,dmg){
 for(let i=0;i<4;i++){const R=(60+60*i)*p.area;artLater(i*.1,()=>artQinRing(x,y,R,dmg))}
 artVfx({look:'qinring',x,y,r:240*p.area,life:.4})
}
function artQinRing(x,y,R,dmg){
 const inner=R-60*p.area
 artEach(x,y,R,(e,d)=>{
  if(d<inner||!artCooled(e,'qinRing',.5))return
  artDeal(e,dmg,'guqin')
  if(e.hp>0)foeAfflict(e,'slow',1.5)
 })
}
// Judge's Brush: one ink dot of the stroke. The first strike comes after the fuse (tick); Thunder Hand
// and other haste shorten the interval between bursts, so a foe in a dense stroke is struck more often.
function artInkDot(x,y,lv,awake,heavy){
 const w=artRun.ws.brush||{n:0},fuse=heavy?.3:.4
 const r=28*p.area*(lv>=3?1.25:1)*(artFlag('inkWide')?1.2:1)*(1+.08*p.count)*(heavy?1.3:1)
 const dmg=artBase('brush')*2.1*artStep(lv,[0,1,1.2,1.2,1.4,1.4])*(heavy?3:1)
 // The wet brush tip already cuts the foes it passes over (half damage, at most twice a second per foe).
 artTipDmg=dmg*.5
 artEach(x,y,r*.8,artInkTip)
 return artZone({x,y,r,life:heavy?.9:lv>=4?1.6:1.1,tick:fuse,fuse,every:.35/(p.haste*(lv>=5?1.15:1)),
  dmg,src:'brush',
  look:heavy?'inkheavy':awake?'inkfire':'ink',burn:awake?artBase('brush')*.5:0,slow:.8,
  flick:awake&&++w.n%4===0,onTick:awake?artInkBurst:null})
}
let artTipDmg=0
function artInkTip(e){
 if(artCooled(e,'inktip',.5))artDeal(e,artTipDmg,'brush')
}
// Dragon-and-Snake Script: every fourth dot also flicks ink at a foe when it bursts.
function artInkBurst(z){
 if(!z.flick)return
 const target=artNearest(z.x,z.y,320)
 if(target)artInkFlick(z,target,1,artBase('brush')*1.6,true)
}
function artInkFlick(from,target,n,dmg,awake){
 artVolley(from,artAngleTo(from,target),n,.18,{v:520,life:.7,r:9,dmg,src:'brush',pierce:1,look:'inkdot',
  burn:awake,onHit:artInkHit})
}
// Ink drops slow the foes they strike; awakened, they also set them alight.
function artInkHit(s,e){
 if(!(e.hp>0))return
 foeAfflict(e,'slow',.8)
 if(s.burn)artIgnite(e,artBase('brush')*.5,2,'brush')
}
// Final Stroke (Lu Mo, three stars): Wind Step lays a heavy stroke along its path.
function artFinalStroke(){
 const lv=p.weapons.brush,awake=!!p.awake.brush,w=artRun.ws.brush
 if(w)w.heavy=.2
 for(let i=1;i<=9;i++)artInkDot(p.x+p.dx*140*i/9,p.y+p.dy*140*i/9,lv,awake,true)
}
// Nine-Ring Broadsword.
function artRingDmg(lv){
 return (artBase('ringdao')*2.6+4*p.count)*artStep(lv,[0,1,1.2,1.2,1.4,1.4])
}
function artRingRoar(w,reach,dmg){
 const R=reach*1.4*(artFlag('ringRoar')?1.3:1)
 const n=artBlast(p.x,p.y,R,dmg*2.5,'ringdao',artRoarHit)
 // Unbroken Escort (Yan Zhaoxue, three stars): the roar heals 2 per foe struck, up to 14.
 if(n&&p.hero===6&&p.stars>=3)heal(Math.min(14,2*n))
 w.rings=0;artRun.roared=time
 artVfx({look:'roar',x:p.x,y:p.y,r:R,life:.45,follow:true})
}
function artRoarHit(e){
 foeAfflict(e,'stun',.6)
 if(artFlag('ringRoar'))knock(e,p.x,p.y,40)
}
// Wind Step cuts every foe along its path (once per dash) and lights a ring if any was cut.
function artRingDash(){
 const w=artRun.ws.ringdao,dmg=artRingDmg(p.weapons.ringdao)*1.2
 let n=0
 artEachInLine(p.x,p.y,Math.atan2(p.dy,p.dx),150,28,e=>{
  if(!artCooled(e,'ringDash',.3))return
  n++;artDeal(e,dmg,'ringdao')
 })
 if(n&&w)w.rings=Math.min(9,(w.rings||0)+1)
}
function artSweep(reach,dmg,stun,push,look){
 const n=artBlast(p.x,p.y,reach,dmg,'staff',e=>{
  if(stun)foeAfflict(e,'stun',.8)
  if(push)knock(e,p.x,p.y,push)
 })
 artVfx({look,x:p.x,y:p.y,r:reach,life:look==='wheel'?.4:.28,follow:true,spin:Math.random()*artTau,stun})
 if(n&&artFlag('staffHeal'))heal(1)
}
function artDaggers(from,a,n,dmg,life,bounce,src,look,crit){
 for(let i=0;i<n;i++){
  const off=Math.ceil(i/2)*(i%2?1:-1)*.14
  artShoot({x:from.x,y:from.y,a:a+off,v:680,life,r:10,dmg,src,look,bounce,crit,onHit:bounce?artRicochet:null})
 }
}
function artRicochet(s){
 if(s.bounce<=0)return
 const next=artNearest(s.x,s.y,260,s.hits)
 if(!next)return
 s.bounce--;s.a=artAngleTo(s,next);s.life=.45;s.pierce++
}
// Shadow clones trail behind you (side by side when there are two).
function artShadeFollow(w,dt,n){
 const clones=w.clones||(w.clones=[])
 while(clones.length<n)clones.push({x:p.x,y:p.y,flash:0})
 clones.length=n
 clones.forEach((c,i)=>{
  const side=n>1?(i?1:-1)*38:0,tx=p.x-p.dx*58-p.dy*side,ty=p.y-p.dy*58+p.dx*side,k=Math.min(1,dt*6)
  c.x+=(tx-c.x)*k;c.y+=(ty-c.y)*k;c.flash-=dt
 })
}
function artShadeEcho(){
 const w=artRun.ws.shade
 if(w&&p.weapons.shade)artLater(.12,()=>{if(p.weapons.shade)artShadeVolley(w,p.weapons.shade,!!p.awake.shade)})
}
// Damage of one Twin Daggers dagger at level lv (level 1 when you do not hold them).
function artDaggerDmg(lv){
 return artBase('daggers')*.6*artStep(lv||1,[0,1,1.2,1.2,1.4,1.4])
}
// Clone daggers deal 50/60/60/75/75% of one of your own daggers (the Shadow Clone level texts).
function artShadeVolley(w,lv,awake){
 if(!w.clones)return
 const dmg=artDaggerDmg(p.weapons.daggers)*artStep(lv,[0,.5,.6,.6,.75,.75]),crit=(lv>=5?.15:0)+(awake?.25:0)
 for(const c of w.clones){
  const t=artNearest(c.x,c.y,400)
  if(!t)continue
  artDaggers(c,artAngleTo(c,t),2+(lv>=3)+p.count,dmg,.55,0,'shade','shadow',crit)
  c.flash=.15;w.fire=true
 }
}
// Flying swords that circle you and take turns lunging through foes.
function artSpiritSwords(w,dt,n,dmg,cd,range,src){
 const blades=w.blades||(w.blades=[])
 while(blades.length<n)blades.push({x:p.x,y:p.y,a:0,mode:0,tx:0,ty:0,hits:new Set()})
 blades.length=n
 w.spin=(w.spin||0)+dt*2.4
 const orbit=72*p.area
 blades.forEach((b,i)=>{
  const ang=w.spin+i*artTau/n,ox=p.x+Math.cos(ang)*orbit,oy=p.y+Math.sin(ang)*orbit
  if(b.mode===0){
   b.x=ox;b.y=oy;b.a=ang+Math.PI/2
   artEach(b.x,b.y,14,e=>{if(artCooled(e,src+'Touch',.5))artDeal(e,dmg*.3,src)})
   return
  }
  const tx=b.mode===1?b.tx:ox,ty=b.mode===1?b.ty:oy,d=Math.hypot(tx-b.x,ty-b.y),step=(b.mode===1?950:800)*dt
  b.a=Math.atan2(ty-b.y,tx-b.x)
  if(d<=step){b.x=tx;b.y=ty;b.mode=b.mode===1?2:0}else{b.x+=(tx-b.x)/d*step;b.y+=(ty-b.y)/d*step}
  if(b.mode===1)artEach(b.x,b.y,18,e=>{if(!b.hits.has(e)){b.hits.add(e);artDeal(e,dmg,src)}})
 })
 if(!artDue(w,dt))return
 const idle=blades.find(b=>b.mode===0),target=idle&&artNearest(idle.x,idle.y,range)
 if(!target)return
 w.t=cd/(p.haste*(1+.5*(n-1)))
 const a=artAngleTo(idle,target)
 idle.mode=1;idle.hits.clear();idle.tx=target.x+Math.cos(a)*70;idle.ty=target.y+Math.sin(a)*70
}
function artLash(ang,reach,half,dmg,aurora){
 const spin=Math.random()<.5?1:-1
 for(const e of foes){
  if(!(e.hp>0)||!artInArc(e,p.x,p.y,reach,ang,half))continue
  artDeal(e,dmg,'ribbon')
  if(e.hp<=0)continue
  // Drag foes along the swing, and slightly toward its tip.
  const t=artAngleTo(p,e)+spin*Math.PI/2
  knock(e,e.x-Math.cos(t)*10,e.y-Math.sin(t)*10,70)
 }
 artVfx({look:aurora?'aurora':'ribbon',x:p.x,y:p.y,a:ang,half,r:reach,spin,life:.32,follow:true})
}
function artStomp(x,y,r,dmg,stun,push,src,look){
 artBlast(x,y,r,dmg,src,e=>{foeAfflict(e,'stun',stun);knock(e,x,y,push)})
 artVfx({look,x,y,r,life:look==='after'?.4:.6,seed:Math.random()*artTau})
}
// Jade Bell's awakened pulse pulls loose qi toward you (game.js moves drops flagged `pull`).
function artPullQi(r){
 if(typeof drops==='undefined'||!Array.isArray(drops))return
 for(const o of drops)if((!o.type||o.type==='qi')&&Math.abs(o.x-p.x)<r&&Math.abs(o.y-p.y)<r)o.pull=true
}
// Orbiting blades (Storm of Knives, Iron Tempest's inner ring).
function artBladeRing(w,dt,n,r,speed,dmg,src,key='spin'){
 w[key]=(w[key]||0)+dt*speed
 for(let j=0;j<n;j++){
  const a=w[key]+j*artTau/n
  artEach(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r,14,e=>{if(artCooled(e,src+'Ring',.35))artDeal(e,dmg,src)})
 }
}
function artGourdLand(s){
 const q=s.pool
 artBlast(s.x,s.y,60*p.area,q.splash,'gourd')
 artZone({x:s.x,y:s.y,r:q.r,life:q.life,every:.5,dmg:q.dmg,src:'gourd',look:q.awake?'dragonfire':'wine',
  burn:q.awake?q.dmg*.6:0,spread:q.awake?'dragon':0})
 artVfx({look:'splash',x:s.x,y:s.y,r:q.r,life:.35,color:q.awake?'#ffd56a':'#ff9b5e'})
}
// A burning foe falls and leaves a small fire behind (Dragon's Breath Wine, Samadhi Wildfire).
function artSpreadFire(e,kind){
 if(artRun.zones.length>artCaps.zones-8)return
 const wild=kind==='samadhi',dmg=p.damage*(wild?.45:.3)
 artZone({x:e.x,y:e.y,r:(wild?50:42)*p.area,life:1.6,every:.5,dmg,src:wild?'wildfire':'gourd',
  look:wild?'samadhi':'dragonfire',burn:dmg*.5})
}
// The spear thrusts along your move direction; if that line is empty it turns toward the nearest foe
// within 50° of it (or straight at the nearest foe while standing still).
function artSpearAim(len,both){
 const move=Math.atan2(p.dy,p.dx),hasLine=a=>artLineHas(a,len,44)||both&&artLineHas(a+Math.PI,len,44)
 if(p.moving&&hasLine(move))return move
 let best=null,bestD=Infinity
 for(const e of foes){
  if(!(e.hp>0))continue
  const d=Math.hypot(e.x-p.x,e.y-p.y),a=Math.atan2(e.y-p.y,e.x-p.x),off=Math.abs(artAngleDiff(move,a))
  if(d>len+e.r||d>=bestD)continue
  if(p.moving&&off>.87&&!(both&&Math.PI-off<=.87))continue
  best=a;bestD=d
 }
 return best
}
function artThrust(ang,len,dmg,both){
 for(const a of both?[ang,ang+Math.PI]:[ang]){
  artEachInLine(p.x,p.y,a,len,44,e=>{artDeal(e,dmg,'spear');if(e.hp>0)knock(e,p.x,p.y,120)})
  artVfx({look:both?'azure':'thrust',x:p.x,y:p.y,a,r:len,life:.24,follow:true})
 }
}
function artTalismanBoom(s){
 artBlast(s.x,s.y,s.blast,s.dmg,s.src)
 artVfx({look:'boom',x:s.x,y:s.y,r:s.blast,life:.3,color:s.sigil?'#ffcf4a':'#ffe08a'})
 if(s.sigil)artZone({x:s.x,y:s.y,r:s.blast*.9,life:2.5,every:.5,dmg:s.dmg*.2,src:'talisman',look:'sigil'})
}
// Hammers on chains orbiting you; returns their heads (also used for drawing). With `fling` (seconds),
// one head at a time lashes out along its chain at a foe in reach, then swings back into orbit.
function artHammers(w,dt,n,R,speed,head,dmg,push,src,fling){
 w.spin=(w.spin||0)+dt*speed
 const heads=w.heads||(w.heads=[])
 while(heads.length<n)heads.push({x:p.x,y:p.y,a:0,r:head,mode:0,tx:0,ty:0})
 heads.length=n
 heads.forEach((h,j)=>{
  const a=w.spin+j*artTau/n,ox=p.x+Math.cos(a)*R,oy=p.y+Math.sin(a)*R
  h.a=a;h.r=head
  if(h.mode===0){h.x=ox;h.y=oy}
  else{
   const tx=h.mode===1?h.tx:ox,ty=h.mode===1?h.ty:oy,d=Math.hypot(tx-h.x,ty-h.y),step=760*dt
   if(d<=step){h.x=tx;h.y=ty;h.mode=h.mode===1?2:0}else{h.x+=(tx-h.x)/d*step;h.y+=(ty-h.y)/d*step}
  }
  artEach(h.x,h.y,head,e=>{
   if(!artCooled(e,src+'Head',.5))return
   artDeal(e,dmg,src)
   if(e.hp>0)knock(e,p.x,p.y,push)
  })
 })
 if(fling&&((w.fling=(w.fling||0)-dt)<=0)){
  const h=heads.find(x=>x.mode===0),target=h&&artNearest(p.x,p.y,330*p.area)
  if(target&&Math.hypot(target.x-p.x,target.y-p.y)>R*.8){
   w.fling=fling/p.haste;w.fire=true
   const a=artAngleTo(p,target)
   h.mode=1;h.tx=target.x+Math.cos(a)*30;h.ty=target.y+Math.sin(a)*30
  }
 }
 return heads
}

// ---- Union kits: artUnions[id](state, dt) ----
// Each union is roughly 1.3x its two awakened parts combined, with its own mechanic and look.
// Base damage of a hero union: it keeps the five-star +25% its awakened signature part had (artBase);
// artForHero already limits these unions to their own hero.
const artHeroD=()=>p.damage*(p.stars>=5?1.25:1)
const artUnions={
 // Bell + palm: tolls that heal and pull qi, each calling chained lightning.
 tribulation(w,dt){
  if(!artDue(w,dt))return
  w.t=1.6/p.haste
  const D=p.damage,r=250*p.area
  artBlast(p.x,p.y,r,D*3,'tribulation')
  artVfx({look:'tribulation',x:p.x,y:p.y,r,life:.7,follow:true})
  heal(3);artPullQi(480)
  for(const e of artRandomFoes(p.x,p.y,520,7+p.count)){
   artVfx({look:'heavens',x:e.x,y:e.y,life:.32,seed:Math.random()*99,color:'#c3a6ff'})
   artDeal(e,D*5,'tribulation')
   artChain(e,2,D*1.5,'tribulation','#d9c6ff')
  }
 },
 // Gourd + talisman: blue-fire talismans leave true-fire pools that leap to nearby foes.
 wildfire(w,dt){
  if(!artDue(w,dt))return
  const n=5+p.count,targets=artRandomFoes(p.x,p.y,480,n)
  if(!targets.length)return
  w.t=1.4/p.haste
  for(let i=0;i<n;i++){
   const e=targets[i%targets.length]
   artShoot({x:p.x,y:p.y,a:artAngleTo(p,e)+(Math.random()-.5)*2,v:360,life:2.4,r:12,dmg:p.damage*1.5,src:'wildfire',
    target:e,turn:6,steer:artHoming,boom:artWildBoom,blast:70*p.area,look:'bluefire'})
  }
 },
 // Spear + hammer: a crescent swing all around, then a line that splits the field.
 halberd(w,dt){
  if(!artDue(w,dt))return
  const R=190*p.area,len=600*p.area,near=artNearest(p.x,p.y,len)
  if(!near)return
  w.t=1.2/p.haste
  // The split follows your movement when foes stand on that line, otherwise it cuts toward the nearest foe
  // (like the spear's aim), so it still lands while your other weapons keep foes at a distance.
  const D=p.damage,move=Math.atan2(p.dy,p.dx),ang=p.moving&&artLineHas(move,len,64)?move:artAngleTo(p,near)
  const swing=(dmg,spin)=>{
   artBlast(p.x,p.y,R,dmg,'halberd',e=>knock(e,p.x,p.y,200))
   artVfx({look:'crescent',x:p.x,y:p.y,r:R,life:.35,follow:true,spin})
  }
  swing(D*2.7,ang)
  artLater(.3,()=>swing(D*1.35,ang+Math.PI))
  artLater(.5,()=>{
   const sx=p.x-Math.cos(ang)*len,sy=p.y-Math.sin(ang)*len
   artEachInLine(sx,sy,ang,len*2,64,e=>{artDeal(e,D*6.3,'halberd');if(e.hp>0)foeAfflict(e,'stun',.35)})
   artVfx({look:'split',x:sx,y:sy,a:ang,r:len*2,life:.45})
  })
 },
 // Knives + hammer: three hammers and six counter-turning blades, flinging knives outward.
 tempest(w,dt){
  const D=p.damage
  artHammers(w,dt,3,135*p.area,2.4,20,D*2.3,180,'tempest')
  artBladeRing(w,dt,6,80*p.area,-4,D*1.4,'tempest','spin2')
  if(!artDue(w,dt))return
  const n=6+p.count,targets=artRandomFoes(p.x,p.y,500,n)
  if(!targets.length)return
  w.t=.8/p.haste
  for(let i=0;i<n;i++){
   const e=targets[i%targets.length],a=w.spin2+i*artTau/n,x=p.x+Math.cos(a)*80*p.area,y=p.y+Math.sin(a)*80*p.area
   artShoot({x,y,a:Math.atan2(e.y-y,e.x-x),v:720,life:.85,r:10,dmg:D*1.27,src:'tempest',pierce:1+p.pierce,look:'steel'})
  }
 },
 // Sword + spirit: a spiral of swords sweeps out and home while three spirit swords lunge.
 myriad(w,dt){
  const D=artHeroD()
  // Reach matches the Jade Sword it is forged from (560), so forging never loses range.
  artSpiritSwords(w.spirit||(w.spirit={t:0}),dt,3,D*3,1.2,560,'myriad')
  if(!artDue(w,dt))return
  const far=artNearest(p.x,p.y,560)
  if(!far)return
  const out=dist(p,far)>420?1.55:1.2
  w.t=1.1/p.haste
  // `claim` is shared by the volley so its swords pick different foes (artMyriadSteer).
  const n=8+2*p.count,turn=++w.n*.35,claim=new Set()
  for(let i=0;i<n;i++)artShoot({x:p.x,y:p.y,a:turn+i*artTau/n,v:560,life:3.2,r:11,dmg:D*1.45,src:'myriad',
   pierce:Infinity,out,steer:artMyriadSteer,claim,look:'myriad'})
  // Lin Yue's Thousand Blades (three stars) carries over: every second volley adds a ring of eight blades.
  if(p.hero===0&&p.stars>=3&&w.n%2===0)
   for(let j=0;j<8;j++)artShoot({x:p.x,y:p.y,a:turn+j*Math.PI/4,v:580,life:.9,r:10,dmg:D*1.2,src:'myriad',
    pierce:4+p.pierce,look:'blade'})
 },
 // Fan + ribbon: a fire bird circles you, scorching its path and shedding returning feathers.
 vermilion(w,dt){
  const D=artHeroD(),R=140*p.area
  w.spin=(w.spin||0)+dt*3.4
  const bird=w.bird||(w.bird={})
  bird.x=p.x+Math.cos(w.spin)*R;bird.y=p.y+Math.sin(w.spin)*R;bird.a=w.spin+Math.PI/2
  artEach(bird.x,bird.y,26*p.area,e=>{
   if(!artCooled(e,'vermilion',.4))return
   artDeal(e,D*2.6,'vermilion')
   if(e.hp>0)artIgnite(e,D*.4,2,'vermilion')
  })
  if((w.trail=(w.trail||0)-dt)<=0){
   w.trail=.2
   artZone({x:bird.x,y:bird.y,r:26*p.area,life:1,every:.5,dmg:D*.4,src:'vermilion',look:'embers'})
  }
  if(!artDue(w,dt))return
  const target=artNearest(bird.x,bird.y,520)
  if(!target)return
  w.t=1.2/p.haste
  artVolley(bird,artAngleTo(bird,target),12+p.count,.2,{v:520,life:2.4,r:11,dmg:D*2.2,src:'vermilion',pierce:Infinity,out:.55,
   steer:artReturning,backMul:artFlag('fanReturn')?1.3:1,onHit:artFeatherHit,bursts:3,look:'feather'})
 },
 // Staff + quake: a burning solar aura and pillars of sunlight that crush and stun.
 pillar(w,dt){
  // The aura keeps the staff's flat bonus (+8, +3 per extra projectile) that its sweeps had.
  const D=artHeroD(),S=D+8+3*p.count
  if((w.aura=(w.aura||0)-dt)<=0){
   w.aura=.4/p.haste
   artBlast(p.x,p.y,250*p.area,S*2.25,'pillar',null,{quiet:true})
  }
  if(!artDue(w,dt))return
  const target=artNearest(p.x,p.y,420)
  if(!target)return
  w.t=1.6/p.haste
  const x=target.x,y=target.y,r=130*p.area
  artVfx({look:'pillarFall',x,y,r,life:.25})
  artLater(.25,()=>{
   const n=artBlast(x,y,r,D*9,'pillar',e=>{foeAfflict(e,'stun',.9);knock(e,x,y,200)})
   artVfx({look:'pillar',x,y,r,life:.6})
   artZone({x,y,r:r*.8,life:2,every:.5,dmg:D*.8,src:'pillar',look:'scorch'})
   if(n&&artFlag('staffHeal'))heal(2)
  })
 },
 // Daggers + shade: ricocheting shadow daggers, and clones that blink in to execute the strongest foes.
 eclipse(w,dt){
  const D=artHeroD()
  artShadeFollow(w,dt,2)
  const volley=w.volley||(w.volley={t:0})
  if(artDue(volley,dt)){
   const t=artNearest(p.x,p.y,420)
   if(t){
    volley.t=.28/p.haste;w.fire=true
    artDaggers(p,artAngleTo(p,t),5+p.count,D*.95,.7,2,'eclipse','umbra',0)
    for(const c of w.clones){
     const ct=artNearest(c.x,c.y,400)
     if(ct)artDaggers(c,artAngleTo(c,ct),2+p.count,D*.5,.55,1,'eclipse','shadow',.25)
    }
   }
  }
  if(!artDue(w,dt))return
  const marks=artRandomFoes(p.x,p.y,420,60).sort((a,b)=>b.hp-a.hp).slice(0,4)
  if(!marks.length)return
  w.t=2/p.haste
  marks.forEach((e,i)=>{
   const c=w.clones[i%2]
   c.x=e.x-34;c.y=e.y;c.flash=.3
   artVfx({look:'eclipse',x:e.x,y:e.y,r:46,life:.55})
   artLater(.1+.08*i,()=>{
    if(!(e.hp>0))return
    const execute=!e.boss&&e.hp<=e.max*.25
    artDeal(e,execute?Math.max(D*6,e.hp/Math.max(.1,p.dmgMul*artTune('heroDmg'))+1):D*6,'eclipse',{crit:true})
   })
  })
 }
}
function artWildBoom(s){
 artBlast(s.x,s.y,s.blast,s.dmg,'wildfire',e=>artIgnite(e,p.damage*.5,2.5,'wildfire','samadhi'))
 artVfx({look:'boom',x:s.x,y:s.y,r:s.blast,life:.3,color:'#7fe3ff'})
 artZone({x:s.x,y:s.y,r:115*p.area,life:3,every:.4,dmg:p.damage*.44,src:'wildfire',look:'samadhi',
  burn:p.damage*.4,spread:'samadhi',gen:0,onTick:artWildLeap})
}
// Once a second a true-fire pool leaps to a nearby foe (its offspring do not leap again).
function artWildLeap(z){
 z.leap=(z.leap||0)+z.every
 if(z.leap<1||z.gen>=1)return
 z.leap=0
 const t=artRandomFoes(z.x,z.y,220,1)[0]
 if(!t)return
 artVfx({look:'leap',x:z.x,y:z.y,x2:t.x,y2:t.y,life:.3})
 artZone({x:t.x,y:t.y,r:z.r*.8,life:2,every:.4,dmg:z.dmg,src:'wildfire',look:'samadhi',burn:z.burn,spread:'samadhi',
  gen:z.gen+1,onTick:artWildLeap})
}
// Myriad swords spiral outward, each converges on the nearest foe no other sword of its volley has
// claimed (the nearest foe at all once every one is taken), then they come home to the player.
function artMyriadSteer(s,dt){
 if(s.age<.35){s.a+=1.6*dt;return}
 if(s.age<s.out){
  if(!s.target){
   s.hits.clear()
   const t=artNearest(s.x,s.y,380,s.claim)||artNearest(s.x,s.y,380)
   if(t&&s.claim)s.claim.add(t)
   s.target=t||{x:s.x+Math.cos(s.a),y:s.y+Math.sin(s.a),hp:0}
  }
  // Once through its foe, the sword seeks the nearest one it has not cut yet.
  if(s.hits.has(s.target)){const t=artNearest(s.x,s.y,380,s.hits);if(t)s.target=t}
  if(s.target.hp>0){const d=artAngleDiff(s.a,artAngleTo(s,s.target)),step=10*dt;s.a+=Math.max(-step,Math.min(step,d))}
  return
 }
 artReturning(s)
}
function artFeatherHit(s,e){
 if(p.hero===1&&p.stars>=3)foeAfflict(e,'slow',1.5)
 if(!s.back||s.bursts<=0)return
 s.bursts--
 const r=80*p.area
 artBlast(e.x,e.y,r,s.dmg*.6,'vermilion',o=>artIgnite(o,p.damage*.3,2,'vermilion'))
 artVfx({look:'bloomBurst',x:e.x,y:e.y,r,life:.35,color:'#ff6a3d'})
}
// ---- Drawing (world space: game.js has already translated the canvas to the player) ----
function artVisible(x,y,margin=140){
 return Math.abs(x-p.x)<W/2+margin&&Math.abs(y-p.y)<H/2+margin
}
function artDisc(x,y,r,fill){
 c.beginPath();c.arc(x,y,Math.max(0,r),0,artTau);c.fillStyle=fill;c.fill()
}
function artRing(x,y,r,stroke,width){
 c.beginPath();c.arc(x,y,Math.max(0,r),0,artTau);c.strokeStyle=stroke;c.lineWidth=width;c.stroke()
}
// A soft radial glow; `color` must be a #rrggbb string.
function artGlow(x,y,r,color,alpha){
 if(r<=0)return
 c.globalAlpha=alpha
 const g=c.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,color);g.addColorStop(1,color+'00')
 c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
}
// A flickering zig-zag line (lightning, chains).
function artJagged(x1,y1,x2,y2,segs,amp,seed){
 const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len,s=seed+Math.floor(time*30)
 c.beginPath();c.moveTo(x1,y1)
 for(let i=1;i<segs;i++){
  const t=i/segs,o=Math.sin(s+i*7.3)*amp
  c.lineTo(x1+dx*t+nx*o,y1+dy*t+ny*o)
 }
 c.lineTo(x2,y2);c.stroke()
}
function artBlade(len,width,fill){
 c.fillStyle=fill;c.beginPath();c.moveTo(len,0);c.lineTo(-len*1.4,width);c.lineTo(-len*.8,0);c.lineTo(-len*1.4,-width);c.fill()
}
function artStreak(from,to,color,width,alpha){
 c.globalAlpha=alpha;c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(from,0);c.lineTo(to,0);c.stroke();c.globalAlpha=1
}
function artPetals(n,rx,ry,fill){
 c.fillStyle=fill
 for(let i=0;i<n;i++){c.rotate(artTau/n);c.beginPath();c.ellipse(rx,0,rx,ry,0,0,artTau);c.fill()}
}

// Projectiles, drawn after translate(x,y) + rotate(angle).
const artShotLooks={
 blade(){artStreak(-40,-10,'#81ffe1',4,.35);artBlade(15,4,'#ebfff5')},
 heaven(){artStreak(-46,-10,'#ffd36b',5,.45);artBlade(18,5,'#fff4c9')},
 petal(){c.rotate(time*14);artPetals(5,8,3,'#ff947e');artDisc(0,0,3,'#ffe3c9')},
 bloom(){artGlow(0,0,20,'#ff6a3d',.5);c.globalAlpha=1;c.rotate(time*14);artPetals(5,9,3.5,'#ffb347');artDisc(0,0,3.5,'#fff1c0')},
 dagger(){artStreak(-24,-6,'#c7a6ff',3,.35);artBlade(12,3,'#e6dbff');c.fillStyle='#c09351';c.fillRect(-11,-1.5,5,3)},
 lotus(){artGlow(0,0,16,'#ff9fd8',.35);c.globalAlpha=1;artStreak(-28,-6,'#ff9fd8',3,.5);artBlade(13,3.5,'#f1e6ff');c.fillStyle='#c09351';c.fillRect(-12,-1.5,5,3)},
 shadow(){artStreak(-30,-6,'#3b2a66',5,.5);c.globalAlpha=.85;artBlade(12,3.5,'#8d6bff');c.globalAlpha=1},
 umbra(){artGlow(0,0,18,'#9a6bff',.45);c.globalAlpha=1;artStreak(-30,-6,'#9a6bff',4,.5);artBlade(13,4,'#140c22');c.strokeStyle='#cbb2ff';c.lineWidth=1;c.stroke()},
 knife(){artStreak(-22,-6,'#d8d2e6',2,.4);artBlade(12,3,'#f1f1f6');c.fillStyle='#8d7350';c.fillRect(-11,-1.5,5,3)},
 steel(){artStreak(-30,-8,'#9fb0c4',3,.5);artBlade(14,3.5,'#e3e9f2');c.fillStyle='#5d6878';c.fillRect(-13,-2,6,4)},
 talisman(){c.rotate(Math.sin(time*12)*.4);c.fillStyle='#ffe08a';c.fillRect(-6,-9,12,18);c.fillStyle='#c0392b';c.fillRect(-1.5,-6,3,12);c.fillRect(-4,-3,8,2)},
 sunseal(){artGlow(0,0,22,'#ffcf4a',.55);c.globalAlpha=1;c.rotate(Math.sin(time*12)*.4);c.fillStyle='#fff0b0';c.fillRect(-6,-9,12,18);c.fillStyle='#e0572a';c.fillRect(-1.5,-6,3,12);c.fillRect(-4,-3,8,2)},
 bluefire(){artGlow(0,0,26,'#7fe3ff',.6);c.globalAlpha=1;c.rotate(Math.sin(time*12)*.4);c.fillStyle='#e8fbff';c.fillRect(-6,-9,12,18);c.fillStyle='#2a8fd8';c.fillRect(-1.5,-6,3,12)},
 dragon(s){
  // An azure dragon: a sinuous body trailing behind its horned head.
  const sc=s.r/30
  c.scale(sc,sc)
  for(let i=7;i>=1;i--){
   const x=-i*13,y=Math.sin(time*14-i*.9)*9
   c.globalAlpha=.25+.08*(8-i);artDisc(x,y,13-i*1.1,i%2?'#4fb6ff':'#9fe2ff')
  }
  c.globalAlpha=1;artGlow(4,0,34,'#7fd4ff',.5);c.globalAlpha=1
  c.fillStyle='#d8f4ff';c.beginPath();c.moveTo(22,0);c.lineTo(2,-12);c.lineTo(-6,0);c.lineTo(2,12);c.fill()
  c.strokeStyle='#ffe9a0';c.lineWidth=2;c.beginPath();c.moveTo(4,-9);c.lineTo(-10,-20);c.moveTo(4,9);c.lineTo(-10,20);c.stroke()
 },
 myriad(){artStreak(-48,-10,'#b8fff0',4,.4);artBlade(17,4.5,'#f3fffb');c.strokeStyle='#ffd98a';c.lineWidth=1;c.stroke()},
 // A sound wave: a thin pale crescent about as wide as its (growing) hit circle, bowed toward its travel.
 wave(s){
  const r=s.r
  c.globalAlpha=.26;c.fillStyle='#9cc4ff';c.beginPath();c.arc(-r*.55,0,r,-1,1);c.arc(-r*.9,0,r*1.02,.95,-.95,true);c.fill()
  c.globalAlpha=.75;c.strokeStyle='#e6f0ff';c.lineWidth=1.5;c.beginPath();c.arc(-r*.55,0,r,-.9,.9);c.stroke();c.globalAlpha=1
 },
 // A flicked drop of ink: black with a pale rim so it reads on dark ground.
 inkdot(){artStreak(-16,-4,'#1a1714',3,.45);artDisc(0,0,5,'#1a1714');c.strokeStyle='#efe2c0';c.lineWidth=1;c.stroke();artDisc(1.5,-1.5,1.4,'#f6efdc')},
 // A crescent of blade qi thrown ahead by the awakened broadsword.
 crescent(s){
  const r=s.r
  artGlow(0,0,r*1.2,'#c3e070',.3);c.globalAlpha=.9;c.fillStyle='#eef3e0'
  c.beginPath();c.arc(-r*.4,0,r,-1.2,1.2);c.arc(-r*.85,0,r*1.05,1.1,-1.1,true);c.fill();c.globalAlpha=1
 },
 feather(){artGlow(0,0,18,'#ff6a3d',.45);c.globalAlpha=1;c.fillStyle='#ff6a3d';c.beginPath();c.ellipse(0,0,13,4.5,0,0,artTau);c.fill();
  c.strokeStyle='#ffd36b';c.lineWidth=1.5;c.beginPath();c.moveTo(-13,0);c.lineTo(12,0);c.stroke()}
}
// A lobbed gourd: a shadow on the ground and the gourd riding an arc above it.
function artDrawLob(s){
 const t=Math.min(1,s.age/s.flight),h=Math.sin(Math.PI*t)*70
 c.globalAlpha=.35;c.fillStyle='#07191c';c.beginPath();c.ellipse(s.x,s.y,9,4,0,0,artTau);c.fill();c.globalAlpha=1
 c.translate(s.x,s.y-h);c.rotate(s.age*9)
 artDisc(0,4,7.5,'#c77a3a');artDisc(0,-5,5,'#d98d47');c.fillStyle='#a3282a';c.fillRect(-4,-1.5,8,2.5);artDisc(0,-10,2,'#6b3b1a')
}

// Ground zones, drawn in world coordinates. k = remaining life fraction.
const artZoneLooks={
 wine(z,k){artPool(z,k,'#ff7a3a','#ffcf7a','#ff4a2a')},
 dragonfire(z,k){artPool(z,k,'#ffb21f','#fff1a8','#ff3d1f');artTongues(z,k,'#ffd84a',6)},
 samadhi(z,k){artPool(z,k,'#39b8ff','#e8fbff','#7fe3ff');artTongues(z,k,'#c9f4ff',5)},
 embers(z,k){artGlow(z.x,z.y,z.r*1.2,'#ff6a3d',.45*k)},
 scorch(z,k){artGlow(z.x,z.y,z.r,'#ffcf4a',.4*k);c.globalAlpha=.5*k;artRing(z.x,z.y,z.r*.9,'#fff1a8',2)},
 petals(z,k){
  c.globalAlpha=Math.min(1,k*2)
  for(let i=0;i<4;i++){
   const a=z.spin+time*1.5+i*artTau/4,r=z.r*.55
   c.save();c.translate(z.x+Math.cos(a)*r,z.y+Math.sin(a)*r);c.rotate(a*2)
   c.fillStyle=i%2?'#ffd36b':'#ff6f8e';c.beginPath();c.ellipse(0,0,7,3,0,0,artTau);c.fill();c.restore()
  }
 },
 ink(z,k){artInk(z,k,'#1a1714','#efe2c0')},
 inkheavy(z,k){artInk(z,k,'#120f0d','#b8402c')},
 inkfire(z,k){artGlow(z.x,z.y,z.r*1.1,'#b8402c',.3*Math.min(1,k*2));artInk(z,k,'#1a1714','#e0704a')},
 sigil(z,k){
  const a=Math.min(1,k*2)
  artGlow(z.x,z.y,z.r,'#ffb21f',.3*a)
  c.globalAlpha=.85*a;artRing(z.x,z.y,z.r*.85,'#ffcf4a',2);artRing(z.x,z.y,z.r*.55,'#ffe9a0',1)
  c.save();c.translate(z.x,z.y);c.rotate(time*1.6);c.strokeStyle='#ffcf4a';c.lineWidth=2;c.beginPath()
  for(let i=0;i<8;i++){const r1=z.r*.6,r2=z.r*.82,b=i*artTau/8;c.moveTo(Math.cos(b)*r1,Math.sin(b)*r1);c.lineTo(Math.cos(b)*r2,Math.sin(b)*r2)}
  c.stroke();c.rotate(-time*1.6);c.fillStyle='#fff1c0';c.font='bold '+Math.round(z.r*.5)+'px serif';c.textAlign='center';c.textBaseline='middle';c.fillText('日',0,1)
  c.restore()
 }
}
function artPool(z,k,mid,core,edge){
 const a=Math.min(1,k*2.5),grow=Math.min(1,(z.max-z.life)/.15+.3)
 artGlow(z.x,z.y,z.r*grow,mid,.55*a)
 c.globalAlpha=.4*a;artRing(z.x,z.y,z.r*grow*.92,edge,2)
 for(let i=0;i<5;i++){
  const b=i*1.7+z.x*.01,r=z.r*.55*((i*37%10)/10),fl=Math.sin(time*9+i*2)
  c.globalAlpha=(.45+.3*fl)*a;artDisc(z.x+Math.cos(b)*r,z.y+Math.sin(b)*r*.7,2.5+fl,core)
 }
}
// A wet ink blot on the ground with a pale rim; a ring splashes out each time it bursts.
function artInk(z,k,ink,rim){
 const a=Math.min(1,k*3),since=z.max-z.life-z.fuse
 c.globalAlpha=.55*a;c.fillStyle=ink;c.beginPath();c.ellipse(z.x,z.y,z.r*.62,z.r*.42,z.x*.05,0,artTau);c.fill()
 c.globalAlpha=.35*a;c.strokeStyle=rim;c.lineWidth=1;c.stroke()
 if(since<0)return
 const f=(since%z.every)/.2
 if(f<1){c.globalAlpha=(1-f)*.8;artRing(z.x,z.y,z.r*(.5+.6*f),rim,2)}
}
// Flame tongues licking upward from a pool.
function artTongues(z,k,color,n){
 c.globalAlpha=.7*Math.min(1,k*2.5);c.fillStyle=color
 for(let i=0;i<n;i++){
  const b=i*artTau/n+z.x*.02,x=z.x+Math.cos(b)*z.r*.6,y=z.y+Math.sin(b)*z.r*.45,h=10+7*Math.sin(time*11+i*1.9)
  c.beginPath();c.moveTo(x-5,y);c.quadraticCurveTo(x+3,y-h*.6,x,y-h);c.quadraticCurveTo(x+1,y-h*.4,x+5,y);c.fill()
 }
}

// Short-lived effects in world coordinates. k = remaining life fraction (1 -> 0).
const artFxLooks={
 bell(f,k){const r=f.r*(1-k*.85);c.globalAlpha=k;artRing(f.x,f.y,r,'#a7fbe0',5);artRing(f.x,f.y,r*.9,'#effff8',1.5);artGlow(f.x,f.y,r,'#a7fbe0',.12*k)},
 chime(f,k){
  const r=f.r*(1-k*.85)
  artGlow(f.x,f.y,r,'#ffda79',.18*k);c.globalAlpha=k;artRing(f.x,f.y,r,'#ffda79',6);artRing(f.x,f.y,r*.86,'#fff6d8',2)
  c.strokeStyle='#ffe9a0';c.lineWidth=2;c.beginPath()
  for(let i=0;i<12;i++){const b=i*artTau/12+time;c.moveTo(f.x+Math.cos(b)*r*.6,f.y+Math.sin(b)*r*.6);c.lineTo(f.x+Math.cos(b)*r*.8,f.y+Math.sin(b)*r*.8)}
  c.stroke()
 },
 tribulation(f,k){
  const r=f.r*(1-k*.8)
  artGlow(f.x,f.y,r,'#8d6bff',.2*k);c.globalAlpha=k;artRing(f.x,f.y,r,'#c3a6ff',6);artRing(f.x,f.y,r*.9,'#ffe9a0',2)
  c.strokeStyle='#efe6ff';c.lineWidth=2
  for(let i=0;i<10;i++){
   const b=i*artTau/10+time*.5,b2=b+.35
   artJagged(f.x+Math.cos(b)*r,f.y+Math.sin(b)*r,f.x+Math.cos(b2)*r,f.y+Math.sin(b2)*r,4,8,i)
  }
 },
 sweep(f,k){
  const r=f.r,lead=f.spin+(1-k)*artTau*1.1
  c.globalAlpha=k*.8;c.strokeStyle=f.stun?'#fff1a0':'#ffda79';c.lineWidth=12;c.lineCap='round'
  c.beginPath();c.arc(f.x,f.y,r*.88,lead-2.4,lead);c.stroke()
  c.globalAlpha=k;c.strokeStyle='#fff6d8';c.lineWidth=2;c.beginPath();c.arc(f.x,f.y,r*.88,lead-1.2,lead);c.stroke()
  c.strokeStyle='#8a5a2b';c.lineWidth=5;c.beginPath();c.moveTo(f.x,f.y);c.lineTo(f.x+Math.cos(lead)*r,f.y+Math.sin(lead)*r);c.stroke()
 },
 wheel(f,k){
  const r=f.r*(1.05-k*.25),rot=f.spin+time*6
  artGlow(f.x,f.y,r,'#ff9a3c',.3*k);c.globalAlpha=k;artRing(f.x,f.y,r,'#ffb347',8);artRing(f.x,f.y,r*.78,'#fff1a8',2)
  c.strokeStyle='#ffd36b';c.lineWidth=3;c.beginPath()
  for(let i=0;i<8;i++){const b=rot+i*artTau/8;c.moveTo(f.x+Math.cos(b)*r*.25,f.y+Math.sin(b)*r*.25);c.lineTo(f.x+Math.cos(b)*r,f.y+Math.sin(b)*r)}
  c.stroke()
 },
 ribbon(f,k){artLashArc(f,k,['#ff6f8e'],14)},
 aurora(f,k){artLashArc(f,k,['#ff6f8e','#ffd36b','#86dfbd'],12)},
 stomp(f,k){artQuakeRing(f,k,'#d9a066','#5b4632',8)},
 collapse(f,k){artQuakeRing(f,k,'#ffcf6a','#7a5a2a',10)},
 after(f,k){c.globalAlpha=k*.8;artRing(f.x,f.y,f.r*(1-k*.3),'#d9a066',4);artRing(f.x,f.y,f.r*(1-k*.3)-6,'#fff1d0',1)},
 peak(f,k){
  // Jagged stone peaks rising out of the ground and sinking back.
  const h=f.r*1.1*Math.sin(Math.PI*Math.min(1,(1-k)*1.6))
  c.globalAlpha=Math.min(1,k*3)
  for(const [ox,s] of [[-14,.7],[12,.8],[0,1]]){
   c.fillStyle=s===1?'#9c8466':'#6f5c47';c.beginPath();c.moveTo(f.x+ox-14*s,f.y+6);c.lineTo(f.x+ox,f.y+6-h*s);c.lineTo(f.x+ox+14*s,f.y+6);c.fill()
   c.fillStyle='#e8d8b8';c.beginPath();c.moveTo(f.x+ox,f.y+6-h*s);c.lineTo(f.x+ox+4*s,f.y+6-h*s*.7);c.lineTo(f.x+ox-3*s,f.y+6-h*s*.75);c.fill()
  }
 },
 thrust(f,k){artSpearLine(f,k,'#7fd4ff',26)},
 azure(f,k){artSpearLine(f,k,'#3f9dff',34)},
 crescent(f,k){
  const r=f.r*(1.1-k*.2),a=f.spin+(1-k)*artTau
  artGlow(f.x,f.y,r,'#ffd36b',.18*k)
  c.globalAlpha=k;c.fillStyle='#ffe9a0';c.beginPath();c.arc(f.x,f.y,r,a-2.6,a);c.arc(f.x+Math.cos(a-1.3)*16,f.y+Math.sin(a-1.3)*16,r-12,a,a-2.6,true);c.fill()
  artRing(f.x,f.y,r,'#ffd36b',2)
 },
 split(f,k){
  c.save();c.translate(f.x,f.y);c.rotate(f.a)
  c.globalAlpha=k*.5;c.fillStyle='#ffd36b';c.fillRect(0,-30*k,f.r,60*k)
  c.globalAlpha=k;c.fillStyle='#ffffff';c.fillRect(0,-4*k-1,f.r,8*k+2)
  c.restore()
 },
 bolt(f,k){artBolt(f,k,f.color||'#8fc8ff','#e8f4ff',3,6)},
 heavens(f,k){
  artBolt(f,k,f.color||'#b9a2ff','#fff6d8',5,7)
  c.globalAlpha=k;c.strokeStyle='#ffe9a0';c.lineWidth=2;c.beginPath()
  for(let i=0;i<9;i++){const b=i*artTau/9,r=34*(1.2-k*.4);c.moveTo(f.x,f.y);c.lineTo(f.x+Math.cos(b)*r,f.y+Math.sin(b)*r*.5)}
  c.stroke()
 },
 chain(f,k){c.globalAlpha=k;c.strokeStyle=f.color;c.lineWidth=2.5;artJagged(f.x,f.y,f.x2,f.y2,6,9,f.x);c.strokeStyle='#ffffff';c.lineWidth=1;artJagged(f.x,f.y,f.x2,f.y2,6,9,f.x)},
 leap(f,k){
  const mx=(f.x+f.x2)/2,my=(f.y+f.y2)/2-60
  c.globalAlpha=k;c.strokeStyle='#7fe3ff';c.lineWidth=4;c.beginPath();c.moveTo(f.x,f.y);c.quadraticCurveTo(mx,my,f.x2,f.y2);c.stroke()
  c.strokeStyle='#e8fbff';c.lineWidth=1.5;c.stroke()
 },
 boom(f,k){const r=f.r*(1.1-k*.6);artGlow(f.x,f.y,r,f.color,.5*k);c.globalAlpha=k;artRing(f.x,f.y,r,f.color,3)},
 bloomBurst(f,k){
  const r=f.r*(1.1-k*.6),col=f.color||'#ff9264'
  artGlow(f.x,f.y,r,col,.4*k)
  c.save();c.translate(f.x,f.y);c.rotate(f.x*.1+(1-k)*2);c.globalAlpha=k;artPetals(6,r*.45,r*.16,col);c.restore()
 },
 splash(f,k){
  const r=f.r*(1.2-k*.7);c.globalAlpha=k;c.fillStyle=f.color
  for(let i=0;i<10;i++){const b=i*artTau/10+f.x;c.beginPath();c.arc(f.x+Math.cos(b)*r,f.y+Math.sin(b)*r*.7,3,0,artTau);c.fill()}
 },
 meteor(f,k){
  const r=f.r*(1.1-k*.5)
  artGlow(f.x,f.y,r,'#ff7a2a',.6*k);c.globalAlpha=k;artRing(f.x,f.y,r,'#ffd36b',4)
  c.strokeStyle='#5b3a24';c.lineWidth=3;c.beginPath()
  for(let i=0;i<6;i++){const b=i*artTau/6+f.y;c.moveTo(f.x+Math.cos(b)*r*.3,f.y+Math.sin(b)*r*.3);c.lineTo(f.x+Math.cos(b)*r*.8,f.y+Math.sin(b)*r*.8)}
  c.stroke()
 },
 pillarFall(f,k){c.globalAlpha=.8;artRing(f.x,f.y,f.r*(.4+.6*(1-k)),'#ffe9a0',2);c.globalAlpha=.35;c.fillStyle='#ffe9a0';c.fillRect(f.x-4,f.y-700,8,700)},
 pillar(f,k){
  const w=f.r*.7*k
  c.globalAlpha=.75*k;const g=c.createLinearGradient(0,f.y-720,0,f.y);g.addColorStop(0,'#ffcf4a00');g.addColorStop(1,'#fff6d8')
  c.fillStyle=g;c.fillRect(f.x-w/2,f.y-720,w,720)
  artGlow(f.x,f.y,f.r*1.2,'#ffcf4a',.6*k);c.globalAlpha=k;artRing(f.x,f.y,f.r*(1.2-k*.4),'#fff1a8',4)
 },
 eclipse(f,k){
  const r=f.r
  artGlow(f.x,f.y-40,r*1.4,'#9a6bff',.5*k);c.globalAlpha=k;artDisc(f.x,f.y-40,r*.55,'#07040d');artRing(f.x,f.y-40,r*.58,'#cbb2ff',2)
  c.strokeStyle='#efe6ff';c.lineWidth=3;c.beginPath();c.arc(f.x,f.y,r,-.9+(1-k)*1.2,.9+(1-k)*1.2);c.stroke()
  c.beginPath();c.moveTo(f.x-r*.8,f.y-r*.8*(1-k));c.lineTo(f.x+r*.8,f.y+r*.8*(1-k));c.stroke()
 },
 // A heavy sabre arc swept from one edge of the cleave to the other.
 cleave(f,k){
  const t=Math.min(1,(1-k)*3),from=f.a-f.half,to=from+2*f.half*t
  c.globalAlpha=.35*k;c.fillStyle='#c3e070';c.beginPath();c.arc(f.x,f.y,f.r,from,to);c.arc(f.x,f.y,f.r*.55,to,from,true);c.fill()
  c.globalAlpha=k;c.strokeStyle='#eef3e8';c.lineWidth=3;c.beginPath();c.arc(f.x,f.y,f.r*.95,from,to);c.stroke()
 },
 // The nine-ring roar: a widening shock ring with the nine iron rings flung around it.
 roar(f,k){
  const r=f.r*(1.05-k*.45)
  artGlow(f.x,f.y,r,'#c3e070',.18*k);c.globalAlpha=k;artRing(f.x,f.y,r,'#dfe8c8',5);artRing(f.x,f.y,r*.86,'#6f8f2f',2)
  c.strokeStyle='#e8e2d0';c.lineWidth=2;c.beginPath()
  for(let i=0;i<9;i++){const b=i*artTau/9+(1-k)*3,x=f.x+Math.cos(b)*r*.7,y=f.y+Math.sin(b)*r*.7;c.moveTo(x+5,y);c.arc(x,y,5,0,artTau)}
  c.stroke()
 },
 // Flowing Water: four pale rings, 0.1s apart, out to f.r.
 qinring(f,k){
  const el=(1-k)*.4
  c.strokeStyle='#cfe3ff';c.lineWidth=2.5
  for(let i=0;i<4;i++){
   const t=(el-i*.1)/.25
   if(t<0||t>1)continue
   c.globalAlpha=(1-t)*.8;c.beginPath();c.arc(f.x,f.y,f.r*(i+1)/4,0,artTau);c.stroke()
  }
 },
 goldbell(f,k){c.globalAlpha=k;c.strokeStyle='#f7c948';c.lineWidth=4;c.beginPath();c.arc(f.x,f.y,40,f.a-.7,f.a+.7);c.stroke()}
}
function artLashArc(f,k,colors,width){
 // The arc unrolls in the swing direction over the effect's life.
 const t=Math.min(1,(1-k)*2.2),from=f.a-f.spin*f.half,to=from+f.spin*2*f.half*t
 c.lineCap='round'
 colors.forEach((col,i)=>{
  const r=f.r*(.92-i*.1)
  c.globalAlpha=k*.75;c.strokeStyle=col;c.lineWidth=width-i*2
  c.beginPath();c.arc(f.x,f.y,r,Math.min(from,to),Math.max(from,to));c.stroke()
 })
 c.globalAlpha=k;c.strokeStyle='#ffe6ee';c.lineWidth=2;c.beginPath();c.arc(f.x,f.y,f.r*.92,Math.min(from,to),Math.max(from,to));c.stroke()
}
function artQuakeRing(f,k,color,crack,cracks){
 const r=f.r*(1-k*.6)
 artGlow(f.x,f.y,r,color,.25*k);c.globalAlpha=k;artRing(f.x,f.y,r,color,6)
 c.strokeStyle=crack;c.lineWidth=3;c.beginPath()
 for(let i=0;i<cracks;i++){
  const b=f.seed+i*artTau/cracks,mid=b+Math.sin(i*3.1)*.15
  c.moveTo(f.x+Math.cos(b)*20,f.y+Math.sin(b)*20)
  c.lineTo(f.x+Math.cos(mid)*f.r*.5,f.y+Math.sin(mid)*f.r*.5)
  c.lineTo(f.x+Math.cos(b)*f.r*.85,f.y+Math.sin(b)*f.r*.85)
 }
 c.stroke()
}
function artSpearLine(f,k,color,width){
 c.save();c.translate(f.x,f.y);c.rotate(f.a)
 const reach=f.r*Math.min(1,(1-k)*3+.25)
 c.globalAlpha=k*.55;c.fillStyle=color;c.beginPath();c.moveTo(0,-width/2);c.lineTo(reach,0);c.lineTo(0,width/2);c.fill()
 c.globalAlpha=k;c.fillStyle='#f2fbff';c.fillRect(0,-2,reach-14,4)
 c.beginPath();c.moveTo(reach+10,0);c.lineTo(reach-14,-7);c.lineTo(reach-14,7);c.fill()
 c.restore()
}
function artBolt(f,k,glow,core,width,segs){
 c.globalAlpha=k;c.strokeStyle=glow;c.lineWidth=width*2.5;artJagged(f.x+24,f.y-430,f.x,f.y,segs,22,f.seed)
 c.strokeStyle=core;c.lineWidth=width;artJagged(f.x+24,f.y-430,f.x,f.y,segs,22,f.seed)
 artGlow(f.x,f.y,40,glow,.5*k)
 c.globalAlpha=k*.8;artRing(f.x,f.y,30*(1.3-k*.6),core,2)
}

// Held weapons: orbiting swords, hammers, blade rings, the fire bird, shadow clones.
// A full flying sword (blade, guard, hilt and tassel); golden and larger once sovereign.
function artDrawSwordSpirits(blades,gold){
 const len=gold?30:24,edge=gold?'#fffbe8':'#e9fbff',glow=gold?'#ffd98a':'#9fe7ff'
 for(const b of blades){
  if(!artVisible(b.x,b.y))continue
  c.save();c.translate(b.x,b.y);c.rotate(b.a)
  if(b.mode)artStreak(-80,-20,glow,8,.35)
  artGlow(0,0,len*1.3,glow,.45);c.globalAlpha=1
  c.fillStyle=edge;c.beginPath();c.moveTo(len,0);c.lineTo(len-8,-4);c.lineTo(-len*.35,-4);c.lineTo(-len*.35,4);c.lineTo(len-8,4);c.fill()
  c.fillStyle=gold?'#e0b04a':'#4f9ab0';c.fillRect(-len*.35-3,-9,4,18)
  c.fillStyle=gold?'#8a5a1a':'#2c5a66';c.fillRect(-len*.35-15,-2.5,12,5)
  c.strokeStyle=gold?'#ff6a3d':'#81ffe1';c.lineWidth=2;c.beginPath();c.moveTo(-len*.35-15,0);c.quadraticCurveTo(-len*.35-24,Math.sin(time*9)*6,-len*.35-32,3);c.stroke()
  c.restore()
 }
 if(gold){c.save();c.globalAlpha=.25;artRing(p.x,p.y,72*p.area,'#ffd98a',1.5);c.restore()}
}
function artDrawHammers(heads,fiery,color){
 for(const h of heads){
  c.save()
  c.globalAlpha=.75;c.strokeStyle='#8b8f96';c.lineWidth=2;c.setLineDash([5,4])
  c.beginPath();c.moveTo(p.x,p.y);c.lineTo(h.x,h.y);c.stroke();c.setLineDash([])
  c.globalAlpha=1
  if(fiery){
   const tx=Math.cos(h.a-Math.PI/2),ty=Math.sin(h.a-Math.PI/2)
   for(let i=1;i<=4;i++)artGlow(h.x+tx*i*9,h.y+ty*i*9,h.r*(1.2-i*.15),'#ff7a2a',.35)
   artGlow(h.x,h.y,h.r*2,'#ffb347',.6);c.globalAlpha=1
  }
  artDisc(h.x,h.y,h.r,color)
  c.strokeStyle=fiery?'#ffe2a0':'#cfd6de';c.lineWidth=3;c.beginPath()
  for(let i=0;i<6;i++){const b=i*artTau/6+h.a;c.moveTo(h.x+Math.cos(b)*h.r,h.y+Math.sin(b)*h.r);c.lineTo(h.x+Math.cos(b)*(h.r+6),h.y+Math.sin(b)*(h.r+6))}
  c.stroke()
  artDisc(h.x-h.r*.3,h.y-h.r*.3,h.r*.3,fiery?'#fff1c0':'#c5ccd6')
  c.restore()
 }
}
function artDrawBladeRing(spin,n,r,fill,glow){
 for(let j=0;j<n;j++){
  const a=spin+j*artTau/n
  c.save();c.translate(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r);c.rotate(a+Math.PI/2*Math.sign(spin||1))
  artGlow(0,0,16,glow,.4);c.globalAlpha=1;artBlade(14,4,fill)
  c.restore()
 }
}
function artDrawBird(b){
 const flap=Math.sin(time*14)
 c.save();c.translate(b.x,b.y);c.rotate(b.a)
 for(let i=1;i<=5;i++)artGlow(-i*12,Math.sin(time*10-i)*4,14-i*1.6,'#ff6a3d',.4)
 artGlow(0,0,34,'#ffb347',.5);c.globalAlpha=1
 c.fillStyle='#ff6a3d'
 for(const s of [1,-1]){c.beginPath();c.moveTo(4,0);c.quadraticCurveTo(-4,s*(26+flap*10),-20,s*(30+flap*12));c.quadraticCurveTo(-10,s*10,-8,0);c.fill()}
 c.fillStyle='#ffd36b';c.beginPath();c.ellipse(0,0,14,6,0,0,artTau);c.fill()
 c.fillStyle='#fff1c0';c.beginPath();c.moveTo(18,0);c.lineTo(10,-4);c.lineTo(10,4);c.fill()
 c.fillStyle='#ff3d1f';c.beginPath();c.moveTo(-12,0);c.lineTo(-34,-8+flap*3);c.lineTo(-28,0);c.lineTo(-34,8-flap*3);c.fill()
 c.restore()
}
// A violet ink silhouette of the hero (hood, robe, trailing scarf) with a fading afterimage.
function artDrawClone(cl,dark){
 const ink=dark?'#120a22':'#2a1d4a',scarf=dark?'#9a6bff':'#b9a2ff'
 c.save();c.translate(cl.x,cl.y)
 artGlow(0,0,50,dark?'#5a32a8':'#9d7bff',cl.flash>0?.75:.4)
 for(const [ox,alpha] of [[-p.dx*14,.25],[0,dark?.9:.7]]){
  c.save();c.translate(ox,-p.dy*14*(ox?1:0));c.globalAlpha=alpha;c.scale(1.5,1.5)
  c.fillStyle=ink;c.beginPath();c.moveTo(-15,22);c.quadraticCurveTo(-12,-2,0,-8);c.quadraticCurveTo(12,-2,15,22);c.fill()
  artDisc(0,-15,7.5,ink)
  c.strokeStyle=scarf;c.lineWidth=2.5;c.beginPath();c.moveTo(-2,-9);c.quadraticCurveTo(-16,-13+Math.sin(time*8)*4,-28,-5);c.stroke()
  c.strokeStyle='#d8d2e6';c.lineWidth=1.5;c.beginPath();c.moveTo(8,4);c.lineTo(20,-6);c.stroke()
  artDisc(3,-16,1.5,dark?'#ffd36b':'#e6dbff')
  c.restore()
 }
 c.restore()
}
function artDrawHeld(){
 const ws=artRun.ws
 if(p.weapons.spirit&&ws.spirit&&ws.spirit.blades)artDrawSwordSpirits(ws.spirit.blades,p.awake.spirit)
 if(p.fused.myriad&&ws.myriad&&ws.myriad.spirit&&ws.myriad.spirit.blades)artDrawSwordSpirits(ws.myriad.spirit.blades,true)
 if(p.weapons.hammer&&ws.hammer&&ws.hammer.heads)artDrawHammers(ws.hammer.heads,p.awake.hammer,p.awake.hammer?'#7a3a1a':'#3c3f45')
 if(p.fused.tempest&&ws.tempest){
  if(ws.tempest.heads)artDrawHammers(ws.tempest.heads,false,'#5d6878')
  artDrawBladeRing(ws.tempest.spin2||0,6,80*p.area,'#e3e9f2','#9fb0c4')
  c.save();c.globalAlpha=.25;c.strokeStyle='#c9d3e0';c.lineWidth=2
  for(let i=0;i<3;i++){const a=time*5+i*2.1;c.beginPath();c.arc(p.x,p.y,105*p.area,a,a+1.2);c.stroke()}
  c.restore()
 }
 if(p.weapons.knives&&p.awake.knives&&ws.knives)artDrawBladeRing(ws.knives.spin||0,4,88*p.area,'#ecdfff','#c7a6ff')
 if(p.fused.vermilion&&ws.vermilion&&ws.vermilion.bird)artDrawBird(ws.vermilion.bird)
 if(p.weapons.shade&&ws.shade&&ws.shade.clones)for(const cl of ws.shade.clones)artDrawClone(cl,p.awake.shade)
 if(p.fused.eclipse&&ws.eclipse&&ws.eclipse.clones)for(const cl of ws.eclipse.clones)artDrawClone(cl,true)
 if(artX.held.length)artXRun(artX.held)
}
// Auras around the player, under everything else.
function artDrawAuras(){
 if(p.fused.pillar){
  const r=250*p.area
  artGlow(p.x,p.y,r,'#ffcf4a',.16+.04*Math.sin(time*4))
  c.globalAlpha=.6;artRing(p.x,p.y,r,'#ffd36b',2)
  c.strokeStyle='#ffe9a0';c.lineWidth=2;c.beginPath()
  for(let i=0;i<12;i++){const b=time*.8+i*artTau/12;c.moveTo(p.x+Math.cos(b)*r*.9,p.y+Math.sin(b)*r*.9);c.lineTo(p.x+Math.cos(b)*r,p.y+Math.sin(b)*r)}
  c.stroke()
 }
 if(p.passives.goldbell){c.globalAlpha=.25+.1*Math.sin(time*3);artRing(p.x,p.y,34,'#f7c948',2)}
 if(p.passives.rhythm&&artRun.flow>.05){
  c.globalAlpha=.6*artRun.flow;c.fillStyle='#ffb3c7'
  for(let i=0;i<5;i++){const b=time*3+i*artTau/5;c.beginPath();c.ellipse(p.x+Math.cos(b)*30,p.y+22+Math.sin(b)*9,5,2,b,0,artTau);c.fill()}
 }
 if(artX.auras.length)artXRun(artX.auras)
}
// Burning, poisoned, chilled and frozen foes, plus Assassin's Mark reticles. Each marker kind is
// batched into one path so hundreds of afflicted foes cost only a handful of canvas calls.
function artDrawStatus(){
 const ice=[],chill=[],burn=[],blue=[],psn=[]
 for(const e of artRun.sick){
  if(!(e.hp>0)||!artVisible(e.x,e.y,40))continue
  const fx=e.fx
  if(fx.iceT>0)ice.push(e);else if(fx.chillT>0)chill.push(e)
  if(fx.burnT>0)(fx.burnSrc==='wildfire'?blue:burn).push(e)
  if(fx.psnT>0)psn.push(e)
 }
 if(ice.length){
  c.beginPath();for(const e of ice){c.moveTo(e.x+e.r*1.1,e.y);c.arc(e.x,e.y,e.r*1.1,0,artTau)}
  c.globalAlpha=.5;c.fillStyle='#bfe9ff';c.fill();c.globalAlpha=.9;c.strokeStyle='#eaf8ff';c.lineWidth=2;c.stroke()
 }
 if(chill.length){
  c.beginPath();for(const e of chill){const y=e.y+e.r*.6;c.moveTo(e.x+e.r*.9,y);c.arc(e.x,y,e.r*.9,0,artTau)}
  c.globalAlpha=.5;c.strokeStyle='#9fd8ff';c.lineWidth=2;c.stroke()
 }
 for(const [list,col] of [[burn,'#ff8a3a'],[blue,'#7fe3ff']]){
  if(!list.length)continue
  c.beginPath()
  for(const e of list){
   const h=8+4*Math.sin(time*12+e.x),top=e.y-e.r
   c.moveTo(e.x-5,top);c.quadraticCurveTo(e.x+3,top-h*.6,e.x,top-h);c.quadraticCurveTo(e.x+1,top-h*.4,e.x+5,top)
  }
  c.globalAlpha=.85;c.fillStyle=col;c.fill()
 }
 if(psn.length){
  c.beginPath()
  for(const e of psn)for(let i=0;i<Math.min(3,1+Math.floor(e.fx.psn/4));i++){
   const x=e.x-6+i*6,y=e.y-e.r-6-((time*20+i*7+e.x)%10)
   c.moveTo(x+2,y);c.arc(x,y,2,0,artTau)
  }
  c.globalAlpha=.8;c.fillStyle='#8fe36a';c.fill()
 }
 if(p.passives.mark){
  c.beginPath()
  for(const e of foes){
   if(!(e.hp>0)||!(e.elite||e.boss)||!artVisible(e.x,e.y,40))continue
   const r=e.r+10,a=time*2
   for(let i=0;i<4;i++){const b=a+i*Math.PI/2;c.moveTo(e.x+Math.cos(b)*r,e.y+Math.sin(b)*r);c.lineTo(e.x+Math.cos(b)*(r+8),e.y+Math.sin(b)*(r+8))}
  }
  c.globalAlpha=.8;c.strokeStyle='#b98cff';c.lineWidth=2;c.stroke()
 }
}
const artUnderFx=new Set(['stomp','collapse','after','pillarFall','splash','roar','qinring'])
function artDrawFx(under){
 for(const f of artRun.vfx){
  if(artUnderFx.has(f.look)!==under)continue
  if(f.follow){f.x=p.x;f.y=p.y}
  if(!artVisible(f.x,f.y,(f.r||0)+200))continue
  c.save();artFxLooks[f.look](f,Math.max(0,f.life/f.max));c.restore()
 }
}
// opts (3D view): auras / zones / fx === false skip that part (a 3D module renders it natively).
function artDrawUnder(opts){
 if(!artRun||!p||!p.weapons)return
 const o=opts||{}
 c.save()
 if(o.auras!==false)artDrawAuras()
 c.globalAlpha=1
 if(o.zones!==false)for(const z of artRun.zones){
  if(!artVisible(z.x,z.y,z.r))continue
  c.save();artZoneLooks[z.look](z,Math.max(0,z.life/z.max));c.restore()
 }
 c.restore()
 if(o.fx!==false)artDrawFx(true)
}
// opts (3D view): held / shots / status / fx === false skip that part (a 3D module renders it natively).
function artDrawOver(opts){
 if(!artRun||!p||!p.weapons)return
 const o=opts||{}
 c.save()
 if(o.held!==false)artDrawHeld()
 if(o.shots!==false)for(const s of artRun.shots){
  if(!artVisible(s.x,s.y))continue
  c.save()
  if(s.lob)artDrawLob(s)
  else{c.translate(s.x,s.y);c.rotate(s.a);artShotLooks[s.look](s)}
  c.restore()
 }
 if(o.status!==false)artDrawStatus()
 c.restore()
 if(o.fx!==false)artDrawFx(false)
}
