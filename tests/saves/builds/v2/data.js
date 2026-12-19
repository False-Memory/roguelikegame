// Static game data: heroes, arts, equipment tables, bounties.
const $=s=>document.querySelector(s)
const pick=list=>list[Math.floor(Math.random()*list.length)]

const heroes=[
 {name:'Lin Yue',weapon:'Jade Sword',art:'Heavenfall',color:'#81ffe1',rate:.49,dash:1.82,
  trait:'Piercing blades cut through two foes. Wind Step recharges 30% faster.',
  evolution:'Every strike calls down a shower of five blades.',
  talents:[[5,'Wind Blade','Blades pierce one more foe',p=>p.pierce++],
   [15,'Swift Wind','Wind Step recharges 20% faster',p=>p.dashCd*=.8],
   [25,'Sword Heart','Fire one more blade',p=>p.count++]],
  signature:['Thousand Blades','Every fourth attack also releases a ring of eight blades.']},
 {name:'Mei Lan',weapon:'Silk Fan',art:'Phoenix Bloom',color:'#ffac92',rate:.68,dash:2.6,
  trait:'Three petals spread outward and return. Move 12% faster with 15 less health.',
  evolution:'Returning petals burst on impact, scorching nearby foes.',
  talents:[[5,'Silken Grace','Move 8% faster',p=>p.speed*=1.08],
   [15,'Petal Storm','Throw one more petal',p=>p.count++],
   [25,'Phoenix Ash','Returning petals deal 30% more damage',p=>p.returnBonus=1.3]],
  signature:['Crimson Wind','Petals slow the foes they cut by 35%.']},
 {name:'Shen Wu',weapon:'Sun Staff',art:'Solar Wheel',color:'#ffda79',rate:.72,dash:2.6,
  trait:'Sweep every foe within reach. Start with 30 extra health.',
  evolution:'A second, wider sweep follows each strike.',
  talents:[[5,'Iron Bones','Take 10% less damage',p=>p.armor+=10],
   [15,'Wide Arc','Sweeps reach 20% farther',p=>p.reach*=1.2],
   [25,'Sun Pulse','Each sweep that lands restores 1 health',p=>p.sweepHeal=1]],
  signature:['Quaking Step','Every third sweep stuns foes for 0.8 seconds.']},
 {name:'Gu Feng',weapon:'Twin Daggers',art:'Shadow Lotus',color:'#c7a6ff',rate:.3,dash:2.2,
  trait:'Rapid twin daggers at close range. +15% crit chance, 8% faster, 10 less health.',
  evolution:'Five daggers per strike, and each one ricochets to a new foe.',
  talents:[[5,'Shadow Edge','+10% crit chance',p=>p.crit+=.1],
   [15,'Twin Fangs','Throw one more dagger',p=>p.count++],
   [25,'Ghost Step','Critical kills recharge Wind Step by 0.3 seconds',p=>p.ghost=true]],
  signature:['Viper Venom','Critical hits poison foes for 60% more damage over 2 seconds.']}
]
const recruitCost=15
const starPerks=[
 [2,'Battle-tested','Begin every run with +1 weapon mastery'],
 [3,'Signature art','Unlocks the hero’s signature technique'],
 [4,'Second Wind','Revive once per run with 50% health'],
 [5,'Awakened','Evolve at mastery 3/4 · evolved weapon deals 25% more damage']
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
const stageInfo=['Standard waves','15% faster foes · +25% Jade','35% more enemy health · +50% Jade']

// Arts learned during a run. Manual arts must first be learned from collected pages.
const arts={
 mastery:{name:'Weapon mastery',max:4,desc:'+5 damage · progress toward evolution',fx:p=>p.damage+=5},
 seal:{name:'Spirit Seal',max:1,desc:'+12% attack speed · required for evolution',fx:p=>p.rate*=.88},
 thunder:{name:'Thunder Hand',max:5,desc:'Attack 12% faster',fx:p=>p.rate=Math.max(.13,p.rate*.88)},
 fang:{name:'Tiger Fang',max:5,desc:'+6 damage to every hit',fx:p=>p.damage+=6},
 bell:{name:'Jade Bell',max:5,desc:'Pulse for 18 more damage every 2 seconds',fx:p=>p.ring+=18},
 dew:{name:'Spring Dew',max:5,desc:'+20 max health and restore 45',fx:p=>{p.max+=20;p.hp=Math.min(p.max,p.hp+45)}},
 mist:{name:'Gathering Mist',max:3,desc:'+55 qi pickup range',fx:p=>p.pickup+=55},
 rain:{name:'Sword Rain',max:3,desc:'Fire another projectile',fx:p=>p.count++,not:2},
 thread:{name:'Silk Thread',max:3,desc:'Pierce one additional enemy',fx:p=>p.pierce++,only:0},
 iron:{name:'Iron Shirt',manual:true,max:3,desc:'Take 8% less damage',fx:p=>p.armor+=8},
 lotus:{name:'Blood Lotus',manual:true,max:3,desc:'+8% chance to heal 2 on each kill',fx:p=>p.lotus+=.08},
 knives:{name:'Flying Daggers',manual:true,max:5,desc:'Hurl one more dagger at a random foe every second',fx:p=>p.knives++},
 palm:{name:'Lightning Palm',manual:true,max:5,desc:'Lightning strikes one more foe every 3 seconds',fx:p=>p.palm++},
 eye:{name:'Eagle Eye',manual:true,max:3,desc:'+8% crit chance and +25% crit damage',fx:p=>{p.crit+=.08;p.critDmg+=.25}},
 shield:{name:'Qi Shield',manual:true,max:3,desc:'A ward blocks one hit · recharges faster each level',fx:p=>p.wardCd=Math.min(p.wardCd||99,[0,14,11,8][p.arts.shield])}
}
const manualIds=Object.keys(arts).filter(id=>arts[id].manual)
const pagesPerManual=3
const evolutions=[
 {id:'chime',name:'Heaven’s Chime',need:{bell:3,mist:1},desc:'Wider pulses pull in qi and heal you'},
 {id:'storm',name:'Nine Heavens Thunder',need:{palm:3,thunder:1},desc:'Lightning strikes twice as often and hits 3 more foes'},
 {id:'swarm',name:'Storm of Knives',need:{knives:3,eye:1},desc:'Four blades orbit you, shredding anything they touch'}
]

// Equipment
const STATS={
 dmg:{name:'Damage',pct:true,roll:4},
 hp:{name:'Max health',roll:9},
 speed:{name:'Move speed',roll:6},
 crit:{name:'Crit chance',pct:true,roll:2.2},
 critDmg:{name:'Crit damage',pct:true,roll:9},
 haste:{name:'Attack speed',pct:true,roll:3},
 armor:{name:'Damage reduction',pct:true,roll:1.8},
 regen:{name:'Health per 5s',roll:.9,dec:true},
 pickup:{name:'Pickup range',roll:12},
 jade:{name:'Jade find',pct:true,roll:6},
 luck:{name:'Fortune',pct:true,roll:6},
 dash:{name:'Wind Step cooldown',pct:true,roll:4,minus:true}
}
const slots=[
 {id:'charm',name:'Charm',glyph:'符',main:'dmg',bases:['Red Tassel','Bronze Charm','Tiger Talisman','Lotus Token']},
 {id:'robe',name:'Robe',glyph:'衣',main:'hp',bases:['Hemp Robe','Silk Robe','Scale Vest','Monk’s Habit']},
 {id:'boots',name:'Boots',glyph:'靴',main:'speed',bases:['Straw Sandals','Cloth Boots','Wind Boots','Deer-hide Boots']},
 {id:'pendant',name:'Pendant',glyph:'玉',main:'crit',bases:['Jade Pendant','Bone Amulet','Prayer Beads','Moon Locket']}
]
const slotIds=slots.map(s=>s.id)
const rarities=[['Common','#c9c6b8'],['Fine','#7fd47f'],['Rare','#6aaaff'],['Epic','#c582ff'],['Legendary','#ffb54a']]
const rarityMul=[1,1.3,1.7,2.2,3]
const uniques={
 charm:[{id:'dragon',name:'Dragon Whisker Tassel',desc:'Every 8th hit calls lightning on 3 foes for 200% damage.'},
  {id:'ember',name:'Ember Heart Charm',desc:'Kills have a 15% chance to explode for 80% damage.'}],
 robe:[{id:'phoenix',name:'Phoenix Feather Robe',desc:'Revive once per run with 50% health.'},
  {id:'turtle',name:'Black Tortoise Vestment',desc:'Every 10 seconds, gain a ward that blocks one hit.'}],
 boots:[{id:'cloud',name:'Cloudstep Boots',desc:'Wind Step releases a shockwave dealing 150% damage.'},
  {id:'swallow',name:'Swallow-wing Boots',desc:'Wind Step recharges 35% faster.'}],
 pendant:[{id:'toad',name:'Golden Toad Pendant',desc:'+40% Jade and double Spirit Stones from foes.'},
  {id:'moon',name:'Moonwell Locket',desc:'Collecting qi has a 10% chance to restore 2 health.'}]
}
const uniqueList=Object.values(uniques).flat()
const bagCap=60

// Permanent Jade upgrades. Indices 0-3 match the original save format.
const paths=[
 ['Iron Body','+12 maximum health',5,r=>10+r*30],
 ['Sword Heart','+2 damage per hit',5,r=>10+r*30],
 ['Cloud Stride','+12 movement speed',5,r=>10+r*30],
 ['Spirit Well','+20 pickup range',5,r=>10+r*30],
 ['Fortune Reading','+1 reroll for art choices each run',3,r=>80+r*90],
 ['Golden Touch','+10% Jade from every run',5,r=>40+r*45],
 ['Keen Eye','+2% critical hit chance',5,r=>30+r*40]
]

const bountyTypes=[
 {id:'kills',text:n=>'Defeat '+n+' enemies',goals:[400,700,1000]},
 {id:'elites',text:n=>'Defeat '+n+' elite foes',goals:[3,5,8]},
 {id:'seconds',text:n=>'Survive '+n/60+' minutes in total',goals:[300,480,720]},
 {id:'wins',text:()=>'Defeat the Summit Master',goals:[1]},
 {id:'items',text:n=>'Find '+n+' pieces of equipment',goals:[4,7,10]},
 {id:'level',text:n=>'Reach level '+n+' in a single run',goals:[12,16,20],max:true},
 {id:'forge',text:n=>'Enhance equipment '+n+' times',goals:[3,5]}
]
