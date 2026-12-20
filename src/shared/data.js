// Static game data: heroes, ranks, stat definitions, equipment tables, bounties.
// Weapons and other arts live in arts.js; the permanent upgrade tree lives in tree.js.
const $=s=>document.querySelector(s)
const pick=list=>list[Math.floor(Math.random()*list.length)]

// Talents are [hero level, name, description, fx(p)]; fx may only touch the player fields
// that buildHero (meta.js) creates. `dash` is the Wind Step cooldown in seconds.
const heroes=[
 {name:'Lin Yue',weapon:'Jade Sword',weaponId:'sword',color:'#81ffe1',dash:1.82,
  trait:'Piercing blades cut through two foes. Wind Step recharges 30% faster.',
  talents:[[5,'Wind Blade','Projectiles pierce one more foe',[['pierce','+',1]]],
   [15,'Swift Wind','Wind Step recharges 20% faster',[['dashCd','*',.8]]],
   [25,'Sword Heart','+1 projectile for every projectile weapon',[['count','+',1]]]],
  signature:['Thousand Blades','Every fourth attack also releases a ring of eight blades.']},
 {name:'Mei Lan',weapon:'Silk Fan',weaponId:'fan',color:'#ffac92',dash:2.6,
  trait:'Three petals spread outward and return. Move 12% faster with 15 less health.',
  talents:[[5,'Silken Grace','Move 8% faster',[['speed','*',1.08]]],
   [15,'Petal Storm','+1 projectile for every projectile weapon',[['count','+',1]]],
   [25,'Phoenix Ash','Returning petals deal 30% more damage',[['flags','flag','fanReturn']]]],
  signature:['Crimson Wind','Petals slow the foes they cut by 35%.']},
 {name:'Shen Wu',weapon:'Sun Staff',weaponId:'staff',color:'#ffda79',dash:2.6,
  trait:'Sweep every foe within reach. Start with 30 extra health.',
  talents:[[5,'Iron Bones','Take 10% less damage',[['armor','+',10]]],
   [15,'Wide Arc','Sweeps and every other area reach 20% farther',[['area','*',1.2]]],
   [25,'Sun Pulse','Each sweep that lands restores 1 health',[['flags','flag','staffHeal']]]],
  signature:['Quaking Step','Every third sweep stuns foes for 0.8 seconds.']},
 {name:'Gu Feng',weapon:'Twin Daggers',weaponId:'daggers',color:'#c7a6ff',dash:2.2,
  trait:'Rapid twin daggers at close range. +15% crit chance, 8% faster, 10 less health.',
  talents:[[5,'Shadow Edge','+10% crit chance',[['crit','+',.1]]],
   [15,'Twin Fangs','+1 projectile for every projectile weapon',[['count','+',1]]],
   [25,'Ghost Step','Critical kills recharge Wind Step by 0.3 seconds',[['flags','flag','ghost']]]],
  signature:['Viper Venom','Critical hits poison foes for 60% more damage over 2 seconds.']},
 // Wave-7 wanderers (recruited with shards, like Gu Feng). meta.js keeps them hidden until figures.js can draw them.
 {name:'Su Wanqing',weapon:'Pine-Wind Guqin',weaponId:'guqin',color:'#9cc4ff',dash:2.5,
  trait:'Sound waves pass through every foe. Standing still for half a second plays 30% faster.',
  talents:[[5,'Clear Tone','Sound waves and every other area reach 15% farther',[['area','*',1.15]]],
   [15,'Seven Strings','+1 projectile for every projectile weapon',[['count','+',1]]],
   [25,'Still Water','While standing still, restore 1 health per second',[['flags','flag','qinStill']]]],
  signature:['Mountain Echo','Every fourth note flies back to you, striking again on the way.']},
 {name:'Lu Mo',weapon:'Judge’s Brush',weaponId:'brush',color:'#efe2c0',dash:1.9,
  trait:'Your brush paints an ink stroke wherever you walk; it bursts a moment later. Move 5% faster.',
  talents:[[5,'Wet Ink','Ink strokes burst 20% wider',[['flags','flag','inkWide']]],
   [15,'Running Script','Wind Step recharges 15% faster',[['dashCd','*',.85]]],
   [25,'Heavy Hand','+1 projectile for every projectile weapon',[['count','+',1]]]],
  signature:['Final Stroke','Wind Step paints a heavy stroke along its path that bursts for triple damage.']},
 {name:'Yan Zhaoxue',weapon:'Nine-Ring Broadsword',weaponId:'ringdao',color:'#c3e070',dash:2,
  trait:'Heavy cleaves light the nine rings; at nine, a roaring spin stuns all around. Wind Step cuts foes in your path. +20 health.',
  talents:[[5,'Ring Song','Critical cleaves light two rings',[['flags','flag','ringCrit']]],
   [15,'Escort’s Stride','Wind Step recharges 15% faster',[['dashCd','*',.85]]],
   [25,'Thunder of Nine Rings','The roar reaches 30% farther and knocks foes back',[['flags','flag','ringRoar']]]],
  signature:['Unbroken Escort','The roar restores 2 health for every foe it strikes (up to 14).']}
]
const recruitCost=15
// [stars, name, description]. The ★3 entry is replaced by each hero's own signature technique.
const starPerks=[
 [2,'Battle-tested','The signature weapon starts every run one level higher · unlocks the third exclusive weapon'],
 [3,'Signature art','Unlocks the hero’s signature technique'],
 [4,'Second Wind','Revive once per run with 50% health · unlocks the second union'],
 [5,'Awakened','The signature weapon awakens one level early · its awakened form deals 25% more damage']
]

// [Renown needed, rank, reward]
const realms=[
 [0,'Initiate','Bamboo Court and two wanderers'],
 [75,'Disciple','Shen Wu and his Sun Staff'],
 [225,'Adept','Ember Pass · faster enemies, +25% Jade'],
 [1200,'Guardian','Moon Shrine · tougher enemies, +50% Jade'],
 [2500,'Master','Reedmist Ferry · the signature weapon starts one level higher'],
 [4500,'Grandmaster','Frostbell Monastery · begin every run with a Jade Bell in a bonus weapon slot'],
 [7000,'Sect Elder','Jade Gate Frontier · +10% Jade from every run'],
 // Wave 8 (ranks.js applies these rewards; rankPerk reads them by index).
 [10000,'Summit Seeker','The Ascent opens'],
 [13500,'Oathbound','Vows open · one set, 8 points'],
 [17500,'Cloud Strider','+1 reroll every run · once: 300 Spirit Stones'],
 [22000,'Peak Warden','A second vow set · 12 points'],
 [27500,'Mist Walker','Ascent rests heal 40% · once: 10 shards for every recruited hero'],
 [34000,'Lantern Bearer','+5% Jade · once: 2,500 Jade'],
 [42000,'Sword Sage','A third vow set · 16 points'],
 [52000,'Jade Arbiter','Every run starts under a qi ward · once: an Epic item'],
 [64000,'Storm Caller','Four gifts at every Ascent rest'],
 [78000,'Hall Master','A fourth vow set · 20 points'],
 [95000,'Vermilion Envoy','+10% hero experience · once: 15 shards for every recruited hero'],
 [115000,'Dragon Vein','One more free level-up at the start of every run'],
 [140000,"Heaven's Witness",'Vow limit 24 points · +5% Renown'],
 [170000,'Mountain Sovereign','The Ascent begins with a gift'],
 [205000,'Starfall Hermit','+1 banish every run · once: 600 Spirit Stones'],
 [250000,'Nine-Peak Elder','Vow limit 30 points'],
 [305000,'Void Treader','+8% loot chance · once: a Legendary item'],
 [370000,'Celestial Envoy','A fall in the Ascent keeps 60% of the purse'],
 [450000,'Sky-Piercing Sage','+15 health and +3% damage at the start of every run'],
 [550000,'Jade Gate Immortal','Wind Step recharges 8% faster · once: 5,000 Jade'],
 [675000,'Lord of Ten Thousand Peaks','The first Ascent rest of a run grants a revive'],
 [825000,'Mistbound Paragon','Once: 40 shards for every recruited hero and a Legendary item'],
 [1000000,'Mistbound Immortal','+10% Jade, Renown and hero experience · gold title · Echoes begin']
]
// Append only: meta.js reads ranks by index (Master 4, Grandmaster 5), game.js start() reads Sect Elder (6).
// Trials 3-5 also need the previous trial's master defeated once (meta.js stageUnlocked).
const stages=['Bamboo Court','Ember Pass','Moon Shrine','Reedmist Ferry','Frostbell Monastery','Jade Gate Frontier']
const stageInfo=['Standard waves','15% faster foes · +25% Jade','35% more enemy health · +50% Jade',
 '55% more enemy health · water spouts · +75% Jade',
 '60% more health, 10% faster foes · icefalls · +100% Jade',
 '80% more health, 10% faster, 10% harder hits · arrow rain, desert gusts · +125% Jade']
// Per-trial modifiers (game.js reads stageMods[stage]||stageMods[0]). hp/speed/dmg: foe multipliers ·
// storm: the hazard storm (every s, n circles, r radius, pattern spiral|ring|line|rain, burst look) ·
// mix: ambient foe shares [guard, archer, scout] (the rest are bandits) · archerAt: archers join after this many s ·
// wash: 2D tint over ordinary foes [colour, alpha] · vig: 3D hurt vignette colour · gust: desert wind twist.
const stageMods=[
 {hp:1,speed:1,dmg:1,storm:{every:13,n:4,r:72,pattern:'spiral',look:'fire'},mix:[.16,.11,.26]},
 {hp:1,speed:1.15,dmg:1,storm:{every:6,n:4,r:72,pattern:'spiral',look:'fire'},mix:[.16,.11,.26]},
 {hp:1.35,speed:1,dmg:1,storm:{every:8,n:7,r:94,pattern:'spiral',look:'fire'},mix:[.16,.11,.26],vig:'#ff5a4a5c'},
 {hp:1.55,speed:1,dmg:1,storm:{every:9,n:6,r:78,pattern:'ring',look:'spout'},mix:[.10,.20,.30],wash:['#3d4f4c',.18]},
 {hp:1.6,speed:1.1,dmg:1,storm:{every:8,n:7,r:70,pattern:'line',look:'ice'},mix:[.26,.08,.20],wash:['#2e3444',.16]},
 {hp:1.8,speed:1.1,dmg:1.1,storm:{every:7,n:7,r:80,pattern:'rain',look:'arrows'},mix:[.18,.20,.24],archerAt:30,wash:['#8a6a3a',.2],gust:true}
]

// Collecting this many pages of a manual adds its art to the level-up choices.
const pagesPerManual=3

// Every bonus that gear or the Meridian Chart can grant. fmtStat (meta.js) prints them.
// pct: shown as a percentage · dec: keeps one decimal · minus: a positive value lowers the stat
// roll: base value of a gear affix (keys without it never appear on gear) · plural: name when not 1
// fmt: custom text for stats that are not a plain bonus (the tree's `ward` is a recharge time)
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
 dash:{name:'Wind Step cooldown',pct:true,roll:4,minus:true},
 atk:{name:'Base damage'},
 area:{name:'Area',pct:true},
 xp:{name:'Qi gained',pct:true},
 heroXp:{name:'Hero experience',pct:true},
 count:{name:'Projectile',plural:'Projectiles'},
 pierce:{name:'Pierce'},
 rerolls:{name:'Reroll',plural:'Rerolls'},
 banishes:{name:'Banish',plural:'Banishes'},
 lives:{name:'Revive',plural:'Revives'},
 weaponSlots:{name:'Weapon slot',plural:'Weapon slots'},
 passiveSlots:{name:'Passive slot',plural:'Passive slots'},
 inscriptionSlots:{name:'Inscription slot',plural:'Inscription slots'},
 startLevel:{name:'Starting level',plural:'Starting levels'},
 dashCharges:{name:'Wind Step charge',plural:'Wind Step charges'},
 enemyHp:{name:'Enemy health',pct:true},
 ward:{name:'Qi ward',fmt:v=>'Qi ward every '+Math.round(v)+'s'}
}

// Equipment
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
 charm:[{id:'dragon',name:'Dragon Whisker Tassel',desc:'Every 8th hit calls lightning on up to 3 foes for 120% damage (at most once every 1.5s).'},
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

// Daily bounties. `max` types track the best single run instead of a running total.
const bountyTypes=[
 {id:'kills',text:n=>'Defeat '+n+' enemies',goals:[400,700,1000]},
 {id:'elites',text:n=>'Defeat '+n+' elite foes',goals:[3,5,8]},
 {id:'seconds',text:n=>'Survive '+n/60+' minutes in total',goals:[300,480,720]},
 {id:'wins',text:()=>'Defeat the master of any trial',goals:[1]},
 {id:'items',text:n=>'Find '+n+' pieces of equipment',goals:[4,7,10]},
 {id:'level',text:n=>'Reach level '+n+' in a single run',goals:[12,16,20],max:true},
 {id:'forge',text:n=>'Enhance equipment '+n+' times',goals:[3,5]},
 {id:'events',text:n=>'Face '+n+' events during your runs',goals:[3,5,8]},
 {id:'awakens',text:n=>'Awaken '+n+' weapons',goals:[2,3,4]},
 {id:'unions',text:()=>'Forge a union weapon',goals:[1]}
]
const bountyReward={jade:60,stones:20,shards:3}
