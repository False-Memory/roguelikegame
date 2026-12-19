// The Meridian Chart: a web of permanent upgrades bought with Jade.
// Six branches radiate from the root. A node can be bought once it touches an owned node;
// its `stats` use the keys of STATS (data.js) and are folded into the hero by buildHero (meta.js).
const treeBranches=[
 {id:'blade',name:'Blade',glyph:'刃',color:'#ff8f78',blurb:'Damage, critical strikes and a larger arsenal.'},
 {id:'wind',name:'Wind',glyph:'风',color:'#7fd6f2',blurb:'Footwork, Wind Step and the tempo of your strikes.'},
 {id:'fortune',name:'Fortune',glyph:'福',color:'#f4d48f',blurb:'Jade, luck and a say in what fate offers.'},
 {id:'sect',name:'Sect',glyph:'宗',color:'#c7a6ff',blurb:'Training, head starts and broader teachings.'},
 {id:'body',name:'Body',glyph:'体',color:'#a8d672',blurb:'Health, protection and second chances.'},
 {id:'spirit',name:'Spirit',glyph:'气',color:'#86dfbd',blurb:'Qi itself: insight, reach and deeper scriptures.'}
]
// The root belongs to no branch. Its branch index -1 resolves to this neutral entry, so
// treeBranches[node.branch] is safe for every node while loops over the six branches skip it.
treeBranches[-1]={id:'root',name:'Origin',glyph:'元',color:'#deb978',blurb:'Where every meridian begins.'}

// Every branch has the same shape: a trunk (t1…t5) that ends in a keystone (k), two side twigs
// (a… leaning towards the previous branch, b… towards the next) that rejoin the trunk at t5,
// and a bridge (x) on the border with the next branch.
// r: distance from the root · turn: degrees off the branch axis · from: nodes it links back to.
const treeShape={
 t1:{kind:'minor',r:88,turn:0,cost:15,from:['root']},
 t2:{kind:'minor',r:158,turn:0,cost:40,from:['t1']},
 a1:{kind:'minor',r:205,turn:-19,cost:70,from:['t2']},
 b1:{kind:'minor',r:205,turn:19,cost:70,from:['t2']},
 t3:{kind:'major',r:232,turn:0,cost:160,from:['t2']},
 a2:{kind:'minor',r:275,turn:-21,cost:130,from:['a1']},
 b2:{kind:'minor',r:275,turn:21,cost:130,from:['b1']},
 t4:{kind:'minor',r:306,turn:0,cost:600,from:['t3']},
 a3:{kind:'major',r:350,turn:-17,cost:1500,from:['a2']},
 b3:{kind:'major',r:350,turn:17,cost:1500,from:['b2']},
 x:{kind:'minor',r:335,turn:30,cost:400,from:['b2','next:a2']},
 t5:{kind:'major',r:382,turn:0,cost:3700,from:['t4','a3','b3']},
 k:{kind:'keystone',r:456,turn:0,cost:8000,from:['t5']}
}

// What each node grants: slot → [name, description, stats, cost override].
// Regeneration is in health per 5 seconds, `dash` is % off the Wind Step cooldown,
// `ward` is the recharge time in seconds of a one-hit ward.
const treeContent={
 blade:{
  t1:['Whetstone','+1 base damage on every hit.',{atk:1}],
  t2:['Keen Edge','+4% damage.',{dmg:4}],
  a1:['Weighted Hilt','+1 base damage.',{atk:1}],
  b1:['Steady Eye','+2% crit chance.',{crit:2}],
  t3:['Battle-Forged','+8% damage and +1 base damage.',{dmg:8,atk:1}],
  a2:['Folded Steel','+6% damage.',{dmg:6}],
  b2:['Vital Points','+12% crit damage.',{critDmg:12}],
  t4:['Killing Intent','+3% crit chance and +8% crit damage.',{crit:3,critDmg:8}],
  a3:['Splitting Stroke','Projectile weapons fire 1 more projectile, but you deal 10% less damage.',{count:1,dmg:-10}],
  b3:['Executioner','+4% crit chance and +20% crit damage.',{crit:4,critDmg:20}],
  x:['Flowing Cut','+2% crit chance and +3% attack speed.',{crit:2,haste:3}],
  t5:['Master’s Edge','Projectiles pierce 1 more foe. +10% damage and +1 base damage.',{pierce:1,dmg:10,atk:1}],
  k:['Arsenal of Heaven','Wield a fourth weapon in every run.',{weaponSlots:1},8500]
 },
 wind:{
  t1:['Light Feet','+6 move speed.',{speed:6}],
  t2:['Quick Hands','+3% attack speed.',{haste:3}],
  a1:['Rapid Draw','+3% attack speed.',{haste:3}],
  b1:['Tailwind','+7 move speed.',{speed:7}],
  t3:['Cloud Stride','+12 move speed. Wind Step recharges 8% faster.',{speed:12,dash:8}],
  a2:['Flurry','+4% attack speed.',{haste:4}],
  b2:['Drifting Leaf','Wind Step recharges 6% faster.',{dash:6}],
  t4:['Breath Control','+4% attack speed and +5 move speed.',{haste:4,speed:5}],
  a3:['Storm Tempo','+8% attack speed.',{haste:8}],
  b3:['Vanishing Step','Wind Step recharges 12% faster. +8 move speed.',{dash:12,speed:8}],
  x:['Lucky Breeze','+5 move speed and +15 pickup range.',{speed:5,pickup:15}],
  t5:['Gale Body','+12 move speed and +5% attack speed.',{speed:12,haste:5}],
  k:['Twin Swallows','Wind Step holds a second charge.',{dashCharges:1}]
 },
 fortune:{
  t1:['Coin Pouch','+6% Jade from every run.',{jade:6}],
  t2:['Sharp Eyes','+5% Fortune: foes drop more, and rarer, loot.',{luck:5}],
  a1:['Scavenger','+15 pickup range.',{pickup:15}],
  b1:['Haggler','+8% Jade.',{jade:8}],
  t3:['Second Glance','+1 reroll of your art choices each run.',{rerolls:1}],
  a2:['Lucky Coin','+7% Fortune.',{luck:7}],
  b2:['Tithe Collector','+10% Jade.',{jade:10}],
  t4:['Auspicious Signs','+8% Fortune and +2% Jade.',{luck:8,jade:2}],
  a3:['Sealed Scroll','+1 banish each run: strike an art from your choices for good. +5% Fortune.',{banishes:1,luck:5}],
  b3:['Fate’s Favour','+1 reroll each run and +3% Jade.',{rerolls:1,jade:3}],
  x:['Patron’s Stipend','+2% Jade and +6% hero experience.',{jade:2,heroXp:6}],
  t5:['Rewritten Stars','+1 reroll and +1 banish each run.',{rerolls:1,banishes:1}],
  k:['Heaven’s Wager','Foes have 25% more health. In return: +20% Jade, +25% Fortune and +15% qi.',{enemyHp:25,jade:20,luck:25,xp:15}]
 },
 sect:{
  t1:['Morning Drills','+6% hero experience.',{heroXp:6}],
  t2:['Basic Forms','+1 base damage.',{atk:1}],
  a1:['Sect Dues','+5% Jade.',{jade:5}],
  b1:['Horse Stance','+8 max health.',{hp:8}],
  t3:['Outer Disciple','Begin every run with 1 free level-up.',{startLevel:1}],
  a2:['Sect Chronicles','+8% hero experience.',{heroXp:8}],
  b2:['Stone Lifting','+10 max health.',{hp:10}],
  t4:['Elder’s Lessons','+10% hero experience and +3% qi.',{heroXp:10,xp:3}],
  a3:['Forbidden Shelf','+1 banish each run and +8% hero experience.',{banishes:1,heroXp:8}],
  b3:['Iron Discipline','+3% damage reduction and +12 max health.',{armor:3,hp:12}],
  x:['Shared Meals','+8 max health and +5% hero experience.',{hp:8,heroXp:5}],
  t5:['Inner Disciple','Begin every run with 1 more free level-up. +10% hero experience.',{startLevel:1,heroXp:10}],
  k:['Hundred Schools','Master a fifth passive art in every run.',{passiveSlots:1},8500]
 },
 body:{
  t1:['Iron Body','+10 max health.',{hp:10}],
  t2:['Thick Skin','+2% damage reduction.',{armor:2}],
  a1:['Endurance','+10 max health.',{hp:10}],
  b1:['Steady Breath','Regenerate 0.5 health every 5 seconds.',{regen:.5}],
  t3:['Bronze Skin','+4% damage reduction and +10 max health.',{armor:4,hp:10}],
  a2:['Ox Strength','+12 max health.',{hp:12}],
  b2:['Warm Blood','Regenerate 0.8 more health every 5 seconds.',{regen:.8}],
  t4:['Unshaken','+3% damage reduction and +8 max health.',{armor:3,hp:8}],
  a3:['Mountain Frame','+25 max health.',{hp:25}],
  b3:['Marrow Cleansing','Regenerate 1.5 more health every 5 seconds. +10 max health.',{regen:1.5,hp:10}],
  x:['Breathing Cycle','Regenerate 0.6 more health every 5 seconds. +3% qi.',{regen:.6,xp:3}],
  t5:['Jade Skin','A qi ward blocks one hit, then recharges over 20 seconds.',{ward:20}],
  k:['Undying Root','Revive one more time each run with 50% health.',{lives:1}]
 },
 spirit:{
  t1:['Open Palm','+15 pickup range.',{pickup:15}],
  t2:['Clear Mind','+3% qi gained.',{xp:3}],
  a1:['Still Water','+3% qi gained.',{xp:3}],
  b1:['Extended Qi','+3% area for every weapon.',{area:3}],
  t3:['Spirit Well','+30 pickup range and +5% qi gained.',{pickup:30,xp:5}],
  a2:['Deep Meditation','+5% qi gained.',{xp:5}],
  b2:['Wide Stance','+4% area.',{area:4}],
  t4:['Resonance','+4% area and +15 pickup range.',{area:4,pickup:15}],
  a3:['Sudden Insight','+10% qi gained.',{xp:10}],
  b3:['Boundless Reach','+8% area.',{area:8}],
  x:['Sword Aura','+3% area and +3% damage.',{area:3,dmg:3}],
  t5:['Ocean of Qi','+8% area and +5% qi gained.',{area:8,xp:5}],
  k:['Third Scripture','Carry a third inscription in every run.',{inscriptionSlots:1},8500]
 }
}

// Lays the chart out in a 1000×1000 box around the root at (500, 500); branch 0 points up
// and the rest follow clockwise, 60° apart.
function treeBuild(){
 const root={id:'root',branch:-1,kind:'root',name:'Dantian',desc:'The sea of qi where every meridian begins.',
  cost:0,stats:{},x:500,y:500,links:[]}
 const nodes=[root],byId={root},rad=Math.PI/180
 treeBranches.forEach((branch,b)=>{
  for(const [slot,shape] of Object.entries(treeShape)){
   const [name,desc,stats,cost=shape.cost]=treeContent[branch.id][slot],angle=(b*60-90+shape.turn)*rad
   const node={id:branch.id+'_'+slot,branch:b,kind:shape.kind,name,desc,cost,stats,
    x:Math.round(500+shape.r*Math.cos(angle)),y:Math.round(500+shape.r*Math.sin(angle)),links:[]}
   nodes.push(node);byId[node.id]=node
  }
 })
 treeBranches.forEach((branch,b)=>{
  const next=treeBranches[(b+1)%treeBranches.length].id
  for(const [slot,shape] of Object.entries(treeShape))for(const from of shape.from){
   const node=byId[branch.id+'_'+slot]
   const other=byId[from==='root'?from:from.startsWith('next:')?next+'_'+from.slice(5):branch.id+'_'+from]
   node.links.push(other.id);other.links.push(node.id)
  }
 })
 return nodes
}
const treeNodes=treeBuild()
const treeIndex=new Map(treeNodes.map(n=>[n.id,n]))

function treeNode(id){return treeIndex.get(id)}
// Ids the account owns. The root is always owned; ids the chart no longer knows are ignored.
function treeOwned(){
 const saved=Array.isArray(account.tree)?account.tree:[]
 return new Set(['root',...saved.filter(id=>treeIndex.has(id))])
}
// 'owned', 'open' (touches an owned node, whether or not it is affordable) or 'locked'.
function treeState(id){
 const node=treeNode(id),owned=treeOwned()
 if(!node)return 'locked'
 if(owned.has(id))return 'owned'
 return node.links.some(link=>owned.has(link))?'open':'locked'
}
function treeBuy(id){
 const node=treeNode(id)
 if(treeState(id)!=='open'||account.jade<node.cost)return false
 account.jade-=node.cost
 account.tree=[...treeOwned()].filter(owned=>owned!=='root').concat(id)
 save();return true
}
function treeSpent(){
 let jade=0
 for(const id of treeOwned())jade+=treeNode(id).cost
 return jade
}
// Returns every node for a full refund.
function treeRespec(){
 const jade=treeSpent()
 account.jade+=jade;account.tree=[]
 save();return jade
}
// Summed stats of every owned node, e.g. {hp:20, dmg:4}.
function treeTotals(){
 const totals={}
 for(const id of treeOwned())for(const [key,value] of Object.entries(treeNode(id).stats))
  totals[key]=+((totals[key]||0)+value).toFixed(2)
 return totals
}
