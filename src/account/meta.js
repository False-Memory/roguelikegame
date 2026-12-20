// Persistent account: saving and migration, hero levels and stars, equipment, manuals,
// bounties, and buildHero, which folds every progression system into the run's player object.
const saveKey='mistbound.survival.v1'
// Gate for the wave-7 heroes (data.js heroes[4..]): a hero joins the roster only once figures.js can draw
// its portrait, so a half-finished hero is never shown. Their save records are kept either way (metaRestore).
if(typeof avatar==='function')for(let i=4;i<heroes.length;i++){
 let ok=false
 try{const svg=avatar(i);ok=typeof svg==='string'&&svg.startsWith('<svg')&&!svg.includes('undefined')}catch{}
 if(!ok){heroes.length=i;break}
}

// ---- Loading: every field is validated on its own, so a partial or damaged save keeps what it can ----
function metaFresh(){
 return metaExtAll({v:metaV,jade:0,best:0,fame:0,wins:0,stones:0,
  heroes:heroes.map(()=>({level:1,xp:0,stars:1,shards:0,recruited:false})),
  bag:[],equip:Object.fromEntries(slotIds.map(s=>[s,0])),pages:{},nextId:1,peril:stages.map(()=>0),daily:null,
  totals:{runs:0,kills:0,elites:0,items:0,bosses:0},tree:[],seen:{},refund:0,
  // A new (or set-aside) account starts with an empty arsenal record, so it is never taken for a pre-wave-8 save.
  arsenal:{v:1,keep:[],fresh:[]}})
}
// metaExt(key, fresh, clean): a feature's own field on account (W8-SPEC.md). fresh() → its default value;
// clean(raw) → a valid value from whatever a save holds under that key. Applied to the current account at once
// (features call it when their file loads) and to every account made later by metaFresh or metaRestore.
// A missing key, a clean() that throws or one that returns undefined all give fresh().
// A clean() that throws is a code bug, not a damaged save: on the live account it puts the game on 'broken' hold, since
// writing fresh() back would lose that field (and a fresh renown record pays every rank gift a second time).
// metaExtFails counts the throws on any account, so metaLoad (and a file check) can tell that cleaning failed.
const metaExts=[]
let metaExtFails=0
function metaExt(key,fresh,clean){
 const x={key,fresh,clean}
 metaExts.push(x)
 if(typeof account==='object'&&account)metaExtOne(account,x,true)
}
function metaExtOne(a,x,live){
 let v
 if(Object.hasOwn(a,x.key)&&typeof x.clean==='function')try{v=x.clean(a[x.key])}catch(err){
  console.error('metaExt '+x.key,err);metaExtFails++
  if(live)metaHoldSet('broken')
 }
 a[x.key]=v===undefined?x.fresh():v
}
function metaExtAll(a){
 for(const x of metaExts)metaExtOne(a,x)
 return a
}
function metaObj(v){return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}
function metaInt(v,fallback=0,min=0,max=Number.MAX_SAFE_INTEGER){
 return typeof v==='number'&&Number.isFinite(v)?Math.floor(Math.min(max,Math.max(min,v))):fallback
}
// Keeps the non-negative numbers of a saved {key: count} object.
function metaCounts(raw){
 const out={}
 for(const [k,v] of Object.entries(metaObj(raw)))if(typeof v==='number'&&Number.isFinite(v)&&v>=0)out[k]=v
 return out
}
function metaHero(raw){
 const o=metaObj(raw),stars=metaInt(o.stars,1,1,5)
 return Object.assign({},o,{level:metaInt(o.level,1,1,stars*10),xp:metaInt(o.xp),stars,shards:metaInt(o.shards),recruited:!!o.recruited})
}
function metaItem(raw){
 const o=metaObj(raw),slot=slotOf(o.slot)
 if(!slot)return null
 const affixes=(Array.isArray(o.affixes)?o.affixes:[])
  .filter(a=>Array.isArray(a)&&Object.hasOwn(STATS,a[0])&&STATS[a[0]].roll&&typeof a[1]==='number'&&Number.isFinite(a[1]))
  .map(a=>[a[0],Math.min(2,Math.max(.1,a[1]))])
 const it=Object.assign({},o,{id:metaInt(o.id),rarity:metaInt(o.rarity,0,0,4),tier:metaInt(o.tier,1,1,99),
  plus:metaInt(o.plus,0,0,10),spent:metaInt(o.spent),affixes,name:typeof o.name==='string'&&o.name?o.name:slot.bases[0],
  locked:!!o.locked,fresh:!!o.fresh})
 if(!uniques[slot.id].some(u=>u.id===it.unique))delete it.unique
 return it
}
// Rebuilds the bag, dropping unreadable items and giving duplicate or missing ids a new one.
function metaBag(raw,savedNext){
 const bag=(Array.isArray(raw)?raw:[]).map(metaItem).filter(Boolean),ids=new Set()
 let next=Math.max(metaInt(savedNext,1,1),1+bag.reduce((top,it)=>Math.max(top,it.id),0))
 for(const it of bag){
  if(!it.id||ids.has(it.id))it.id=next++
  ids.add(it.id)
 }
 return {bag,next}
}
// A daily record is kept only when it is intact; otherwise daily() deals fresh bounties.
function metaDaily(raw){
 const d=metaObj(raw)
 if(typeof d.day!=='string'||!Array.isArray(d.list)||!d.list.length)return null
 const list=d.list.map(metaObj)
 if(!list.every(b=>bountyTypes.some(t=>t.id===b.type)&&metaInt(b.goal)>0))return null
 return {day:d.day,list:list.map(b=>({type:b.type,goal:b.goal,claimed:!!b.claimed})),stats:metaCounts(d.stats),bonus:!!d.bonus}
}
// Jade prices of the seven linear upgrades (v1/v2 `ranks`) that the Meridian Chart replaced:
// [highest rank, price of the next rank].
const metaOldRanks=[[5,r=>10+r*30],[5,r=>10+r*30],[5,r=>10+r*30],[5,r=>10+r*30],[3,r=>80+r*90],[5,r=>40+r*45],[5,r=>30+r*40]]
function metaRankRefund(ranks){
 let jade=0
 metaOldRanks.forEach(([top,price],i)=>{
  for(let r=0;r<metaInt(ranks?.[i],0,0,top);r++)jade+=price(r)
 })
 return jade
}
// ---- Save version: account.v (a whole number; a save without one, or with anything else there, is 0) ----
// metaSteps[n] upgrades a version-n save to n+1. A save newer than metaV is never written over (metaHold 'newer').
const metaV=1
// Frozen once shipped. Literal values only (runs before feature files load). Never reuse a removed field or id.
// A step works on a shallow copy: it may replace a top-level field but must not change the objects inside the old save.
const metaSteps=[
 // 0→1: arts a pre-wave-8 save already had stay unlocked for good (the list arts.js artArsOld keeps). Before this step
 // arts.js decided it by whether localStorage held a save, so the same save gave another result where storage was refused.
 o=>{if(!Array.isArray(o.arsenal?.keep))o.arsenal={v:1,keep:['spirit','ribbon','quake','shade','thread','rhythm',
   'goldbell','mark','myriad','vermilion','pillar','eclipse'],fresh:Array.isArray(o.arsenal?.fresh)?o.arsenal.fresh:[]}},
]
const metaVer=o=>Number.isInteger(o?.v)&&o.v>=0?o.v:0
// {v:0} first keeps v the first key of every save, where a person or another program reading the file sees it at once.
function metaUp(old){const o=Object.assign({v:0},old);for(let n=metaVer(o);n<metaV;n++)metaSteps[n](o);o.v=Math.max(metaV,metaVer(old));return o}
// The stored text of a save, kept once under saveKey+'.v'+n before its first upgrade from version n (a way back
// if a step turns out wrong). Never written over.
function metaKeepOld(raw,n){
 const k=saveKey+'.v'+n
 try{if(localStorage.getItem(k)==null)localStorage.setItem(k,raw)}catch{}
}
// Turns a parsed save of any version into a clean account. Fields this file does not know
// (added by other parts of the game) pass through untouched. The version is never lowered.
function metaRestore(old){
 old=metaUp(old)
 const fresh=metaFresh(),a=Object.assign({},old),{bag,next}=metaBag(old.bag,old.nextId)
 for(const k of ['jade','best','fame','wins','stones'])a[k]=metaInt(old[k])
 // Records past the current roster (a hero hidden by the gate above) are kept, never dropped.
 const oldHeroes=Array.isArray(old.heroes)?old.heroes:[]
 a.heroes=fresh.heroes.map((h,i)=>metaHero(oldHeroes[i])).concat(oldHeroes.slice(fresh.heroes.length).map(metaHero))
 a.bag=bag;a.nextId=next
 a.equip=Object.fromEntries(slotIds.map(s=>[s,bag.some(it=>it.slot===s&&it.id===old.equip?.[s])?old.equip[s]:0]))
 a.pages=metaCounts(old.pages)
 a.peril=fresh.peril.map((v,i)=>metaInt(old.peril?.[i],0,0,10))
 a.daily=metaDaily(old.daily)
 a.totals=Object.assign(fresh.totals,metaCounts(old.totals))
 a.tree=[...new Set((Array.isArray(old.tree)?old.tree:[]).filter(id=>typeof id==='string'))]
 a.seen=Object.fromEntries(Object.entries(metaObj(old.seen)).filter(e=>e[1]).map(e=>[e[0],true]))
 const refund=Array.isArray(old.ranks)?metaRankRefund(old.ranks):0
 delete a.ranks
 a.jade+=refund;a.refund=metaInt(old.refund)+refund
 a.v=old.v
 return metaExtAll(a)
}

// ---- Storage of the account key, and the holds ----
// metaStore is the one place that reads and writes the account key (online it becomes the cache of the server copy).
// set(null) removes the key. set() leaves `persistent` alone and returns false when the browser refuses, so a caller
// with its own fallback (saves.js loading a file) can still tell "full" from "refused altogether".
// metaLast: the exact text this page last read from or wrote to the key. Every write through set() keeps it.
const metaStore={
 get(){try{return localStorage.getItem(saveKey)}catch{persistent=false;return null}},
 set(text){try{text==null?localStorage.removeItem(saveKey):localStorage.setItem(saveKey,text);metaLast=text==null?null:String(text);return true}catch{return false}},
 aside(raw){try{localStorage.setItem(saveKey+'.unreadable',raw)}catch{}},
}
// The one clock for saved times and the daily date (a test or a server swaps this function).
function metaNow(){return Date.now()}
// metaHold: '' while saving normally; otherwise the game plays on and writes nothing to the account key:
//  'newer'  the stored save has a higher version than this code reads (metaHoldV); writing would cut what this code
//           does not know (heroes past the roster, items of an unknown slot, ...);
//  'broken' the save parsed but this code's cleaning threw: a code bug, so the stored text is left as it was;
//  'stale'  the stored text is not what this page last read or wrote: another tab (or a copy of the game) saved since.
// The first hold raised stays. saves.js shows it and offers the ways out (it may clear metaHold itself).
function metaHoldSet(h){
 if(metaHold)return
 metaHold=h;console.warn('Progress is not being saved: hold '+h+' (save version '+metaHoldV+', this code reads '+metaV+')')
}
// The stored text is no longer what this page last read or wrote (another tab, or another copy of the game, saved).
// Its version is looked at first: a save of a higher version always wins over this page, so it is held 'newer' (whose
// card has no way to keep this page's progress), replacing a 'stale' or 'broken' hold; otherwise 'stale'.
function metaHoldChanged(text){
 let v=0
 try{v=metaVer(JSON.parse(text))}catch{}
 if(v<=metaV){metaHoldSet('stale');return}
 if(metaHold==='newer')return
 metaHoldV=v;metaHold='';metaHoldSet('newer')
}
// Returns true when the account was written, false when it was not (a hold, or storage refused or full).
// The holds are checked before savOnWrite, so neither the save stamp nor a linked save file moves while held.
function metaWrite(data){
 if(metaHold)return false
 const now=metaStore.get()
 // Not gated on `persistent`: after one failed write (storage full) or a read that failed at load, another tab's save
 // must still stop this one. Storage refused altogether reads null, as metaLast is, so it raises no hold.
 if(now!==metaLast){metaHoldChanged(now);return false}
 // saves.js: stamps the save (counter, time) and keeps a linked save file up to date
 if(typeof savOnWrite==='function')try{savOnWrite(data)}catch(err){console.error('savOnWrite',err)}
 if(metaStore.set(JSON.stringify(data))){
  if(typeof cloudSaved==='function')cloudSaved(data)
  return true
 }
 persistent=false;return false
}
// An unreadable save is set aside under a second key before the next save() replaces it.
function metaSetAside(raw){metaStore.aside(raw)}
// Reads the account. Nothing stored, or storage refused: a fresh account and no hold. Text that is not a JSON object:
// set aside and replaced by a fresh account (a damaged save, as before). Otherwise the hold is decided here, not in
// saves.js: ranks.js saves at load, before saves.js exists.
function metaLoad(){
 const raw=metaStore.get()
 metaLast=raw
 if(!raw)return metaFresh()
 let old=null
 try{old=JSON.parse(raw)}catch{}
 if(!old||typeof old!=='object'||Array.isArray(old)){metaSetAside(raw);return metaFresh()}
 const n=metaHoldV=metaVer(old),fails=metaExtFails
 if(n>metaV)metaHoldSet('newer')
 else if(n<metaV)metaKeepOld(raw,n)
 let restored=null
 try{restored=metaRestore(old)}catch(err){console.error('metaRestore',err)}
 if(!restored||metaExtFails>fails)metaHoldSet('broken')
 if(!restored)return metaFresh()
 // A migrated save is written back at once so the refund is banked exactly once (never while held).
 if('ranks' in old&&!metaHold)metaWrite(restored)
 return restored
}
let persistent=true,metaLast=null,metaHold='',metaHoldV=0
let account=metaLoad()
// Returns whether the account was written (false while held: metaHold says why, or when storage refused it).
function save(){return metaWrite(account)}

function rankIndex(){return realms.findLastIndex(r=>account.fame>=r[0])}
// Stages past the first three also need the previous stage's master defeated once (any tribulation).
function stageUnlocked(i){return !i||(rankIndex()>i&&(i<3||(account.peril[i-1]||0)>=1))}

// ---- Hero levels and stars ----
const xpNeed=level=>50+level*35
const levelCap=h=>h.stars*10
const starCost=stars=>({shards:[10,20,40,80][stars-1],jade:[50,150,1500,4000][stars-1]})
// Shen Wu (hero 2) joins with rank, never with shards.
const heroJoinsByRank=i=>i===2
function isUnlocked(i){
 return i<2||(heroJoinsByRank(i)?rankIndex()>=1:!!account.heroes[i]?.recruited)
}
// Whether recruit(i) and ascend(i) would succeed now. The menus ask these instead of repeating the rules.
function canRecruit(i){
 const h=account.heroes[i]
 return !!h&&!isUnlocked(i)&&!heroJoinsByRank(i)&&h.shards>=recruitCost
}
function canAscend(i){
 const h=account.heroes[i]
 if(!h||h.stars>=5)return false
 const cost=starCost(h.stars)
 return h.shards>=cost.shards&&account.jade>=cost.jade
}
// Returns how many levels were gained. XP past the level cap waits for the next star.
function gainHeroXp(i,xp){
 const h=account.heroes[i];let ups=0
 h.xp+=Math.max(0,Math.round(xp)||0)
 while(h.level<levelCap(h)&&h.xp>=xpNeed(h.level)){h.xp-=xpNeed(h.level);h.level++;ups++}
 if(h.level>=levelCap(h))h.xp=Math.min(h.xp,xpNeed(h.level))
 return ups
}
function ascend(i){
 if(!canAscend(i))return false
 const h=account.heroes[i],cost=starCost(h.stars)
 h.shards-=cost.shards;account.jade-=cost.jade;h.stars++
 gainHeroXp(i,0);save();return true
}
function recruit(i){
 if(!canRecruit(i))return false
 const h=account.heroes[i]
 h.shards-=recruitCost;h.recruited=true;save();return true
}

// ---- Manuals and the codex ----
const learned=id=>(account.pages[id]||0)>=pagesPerManual
// The manual the next found page belongs to, or null when every manual is complete.
// `pending` holds pages found earlier in the same run.
function nextPage(pending={}){
 const have=id=>(account.pages[id]||0)+(pending[id]||0)
 const open=manualIds.filter(id=>have(id)<pagesPerManual)
 // Finish a manual already started before opening a new one.
 const started=open.filter(id=>have(id)>0)
 return open.length?pick(started.length?started:open):null
}
function markSeen(id){account.seen[id]=true}

// ---- Equipment ----
function slotOf(id){return slots.find(s=>s.id===id)}
// Gear grows with tier on a logarithmic curve (T2 ×1.14, T3 ×1.22, T5 ×1.32, T11 ×1.48, T16 ×1.55):
// close to the old linear growth at first, but deep tribulations no longer multiply gear several times over.
const tierMul=t=>1+.2*Math.log(Math.max(1,t))
function rollRarity(luck,min=0){
 const x=Math.random()**(1/(1+Math.max(0,luck||0)))
 return Math.min(4,Math.max(min,x>.985?4:x>.92?3:x>.76?2:x>.46?1:0))
}
function makeItem(tier,luck=0,min=0,slot){
 const s=slotOf(slot)||pick(slots)
 tier=Math.max(1,Math.floor(tier)||1)
 const rarity=rollRarity(luck+tier*.08,min)
 const pool=Object.keys(STATS).filter(k=>STATS[k].roll&&k!==s.main),affixes=[]
 while(affixes.length<[0,1,2,3,3][rarity])
  affixes.push([pool.splice(Math.floor(Math.random()*pool.length),1)[0],+(.7+Math.random()*.6).toFixed(2)])
 const item={id:account.nextId++,slot:s.id,rarity,tier,plus:0,spent:0,affixes,name:pick(s.bases)}
 if(rarity===4){const u=pick(uniques[s.id]);item.unique=u.id;item.name=u.name}
 return item
}
// Enhancement: +10% main stat and +4% affixes for each of the first three levels, then +3% / +1%.
const metaPlusMain=plus=>1+.1*Math.min(3,plus)+.03*Math.max(0,plus-3)
const metaPlusAffix=plus=>1+.04*Math.min(3,plus)+.01*Math.max(0,plus-3)
function itemStats(it){
 const out={},m=rarityMul[it.rarity]*tierMul(it.tier),main=slotOf(it.slot).main
 out[main]=STATS[main].roll*2*m*metaPlusMain(it.plus)
 for(const [k,f] of it.affixes)out[k]=(out[k]||0)+STATS[k].roll*m*f*metaPlusAffix(it.plus)
 return out
}
// '+12% Damage', '−8% Wind Step cooldown', '+2 Rerolls'. A negative value flips the sign.
function fmtStat(k,v){
 const s=Object.hasOwn(STATS,k)?STATS[k]:{name:k}
 v=Number.isFinite(v)?v:0
 if(s.fmt)return s.fmt(v)
 const n=+Math.abs(v).toFixed(s.pct||s.dec?1:0),sign=(s.minus?-v:v)<0?'−':'+'
 return sign+n+(s.pct?'%':'')+' '+(n!==1&&s.plural||s.name)
}
const itemById=id=>account.bag.find(it=>it.id===id)
const isEquipped=it=>account.equip[it.slot]===it.id
const uniqueOf=it=>it.unique&&uniqueList.find(u=>u.id===it.unique)
function equippedItems(){
 return slotIds.map(s=>itemById(account.equip[s])).filter(Boolean)
}
// t: summed stats of the equipped gear · u: Set of equipped legendary ids
function gearTotals(){
 const t={},u=new Set()
 for(const it of equippedItems()){
  for(const [k,v] of Object.entries(itemStats(it)))t[k]=(t[k]||0)+v
  if(it.unique)u.add(it.unique)
 }
 return {t,u}
}
// Jade price grows with the item's tier: forging deep-tribulation gear is a lasting Jade sink.
const enhanceCost=it=>({stones:4*(it.plus+1)*(it.rarity+1),jade:5*(it.plus+1)*Math.max(1,Math.floor(it.tier)||1)})
function enhance(it){
 const c=enhanceCost(it)
 if(it.plus>=10||account.stones<c.stones||account.jade<c.jade)return false
 account.stones-=c.stones;account.jade-=c.jade;it.spent=(it.spent||0)+c.stones;it.plus++
 track('forge',1);save();return true
}
const salvageValue=it=>[2,5,12,30,80][it.rarity]+Math.floor((it.spent||0)*.5)
// Breaks an item down into Spirit Stones and returns how many; equipped and locked items are refused (0).
function salvage(it){
 if(!account.bag.includes(it)||isEquipped(it)||it.locked)return 0
 account.bag=account.bag.filter(x=>x!==it)
 const n=salvageValue(it);account.stones+=n
 save();return n
}
// Equips the item, or unequips it when it is already worn. Returns whether it is worn afterwards.
function equip(it){
 if(!account.bag.includes(it))return false
 account.equip[it.slot]=isEquipped(it)?0:it.id
 save();return isEquipped(it)
}
// Adds a new item to the bag, or salvages it when the bag is full (returns false).
function storeItem(it){
 if(account.bag.length>=bagCap){account.stones+=salvageValue(it);return false}
 it.fresh=true
 account.bag.push(it);return true
}

// ---- The stats a hero brings into a run ----
// Base differences between the heroes; everything else about them comes from their weapons.
const metaHeroBase=[{},{speed:1.12,hp:-15},{hp:30},{speed:1.08,hp:-10,crit:.15},{},{speed:1.05},{hp:20,speed:.97}]
// Recharge time of the one-hit ward: the fastest of the sources owned, 0 when there is none.
function metaWardCd(uniqueIds,tree){
 const sources=[uniqueIds.has('turtle')?10:0,tree.ward||0].filter(cd=>cd>0)
 return sources.length?Math.min(...sources):0
}
// Jade find from gear and the Meridian Chart stops at +60% (in-run blessings still add on top).
const metaJadeCap=.6
function buildHero(i){
 const acc=account.heroes[i],hero=heroes[i],base=metaHeroBase[i]||{},{t:gear,u}=gearTotals(),tree=treeTotals(),rank=rankIndex()
 const bonus=k=>(gear[k]||0)+(tree[k]||0),whole=k=>Math.max(0,Math.round(bonus(k)))
 const p={hero:i,stars:acc.stars,heroLevel:acc.level,x:0,y:0,dx:1,dy:0,face:1,
  max:Math.max(10,100+(base.hp||0)+bonus('hp')+2*(acc.level-1)),
  armor:bonus('armor'),regen:Math.max(0,bonus('regen'))/5,
  lives:(acc.stars>=4)+u.has('phoenix')+whole('lives'),
  damage:Math.max(1,13+bonus('atk')),
  dmgMul:Math.max(.1,1+bonus('dmg')/100)*(1+.02*(acc.level-1))*(1+.08*(acc.stars-1)),
  haste:Math.max(1,1+bonus('haste')/100),area:Math.max(1,1+bonus('area')/100),
  count:whole('count'),pierce:whole('pierce'),
  crit:.05+(base.crit||0)+bonus('crit')/100,critDmg:1.5+bonus('critDmg')/100,
  speed:(195+bonus('speed'))*(base.speed||1),
  dashCd:hero.dash*(1-Math.min(60,bonus('dash'))/100)*(u.has('swallow')?.65:1),dashCharges:1+whole('dashCharges'),
  pickup:100+bonus('pickup'),xpMul:1+bonus('xp')/100,jadeFind:Math.min(metaJadeCap,Math.max(0,bonus('jade')/100)),luck:bonus('luck')/100,
  heroXpMul:1+bonus('heroXp')/100,
  rerolls:whole('rerolls'),banishes:whole('banishes'),
  weaponSlots:3+whole('weaponSlots')+(rank>=5),passiveSlots:4+whole('passiveSlots'),inscriptionSlots:2+whole('inscriptionSlots'),
  startLevel:whole('startLevel'),wardCd:metaWardCd(u,tree),enemyHp:Math.max(.25,1+bonus('enemyHp')/100),
  sigStart:1+(rank>=4)+(acc.stars>=2),startWith:rank>=5?['bell']:[],
  flags:new Set(),uniques:u,mods:[]}
 for(const [level,name,,mods] of hero.talents)if(acc.level>=level)statApply(p,mods,'talent:'+name)
 // Never shorter than a Wind Step's 0.32s of invulnerability, so dashing cannot chain i-frames.
 p.dashCd=Math.max(.4,p.dashCd)
 p.max=Math.round(p.max*(1+.08*(acc.stars-1)));p.hp=p.max
 return p
}
// One comparable rating for a built hero: offence (weakened by tougher foes, widened by extra
// art slots and head starts) plus survivability and mobility. A fresh hero rates about 420.
function power(p){
 const crit=1+Math.min(.75,p.crit)*(p.critDmg-1)
 const volley=1+.2*p.count+.05*p.pierce
 const arsenal=1+.25*(p.weaponSlots-3)+.08*(p.passiveSlots-4)+.1*(p.inscriptionSlots-2)
  +.05*(p.sigStart-1)+.04*p.startLevel+.04*p.startWith.length
 const offence=p.damage*p.dmgMul*crit*p.haste*volley*Math.sqrt(p.area)*arsenal/p.enemyHp
 const toughness=p.max*(1+.4*p.lives)/(1-Math.min(60,p.armor)/100)+p.regen*45+(p.wardCd?300/p.wardCd:0)
 const mobility=p.speed*.4+20*(p.dashCharges-1)
 return Math.round(offence*16.5+toughness*1.5+mobility)
}

// ---- Daily bounties ----
function today(){
 const d=new Date(metaNow());return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()
}
// Today's three bounties, dealt from the date so they are the same all day.
function daily(){
 const day=today()
 if(account.daily?.day!==day){
  let seed=[...day].reduce((a,ch)=>(a*31+ch.charCodeAt(0))%2147483646,7)+1
  const rnd=()=>(seed=seed*16807%2147483647)/2147483647
  const pool=bountyTypes.slice(),list=[]
  while(list.length<3){
   const b=pool.splice(Math.floor(rnd()*pool.length),1)[0]
   list.push({type:b.id,goal:b.goals[Math.floor(rnd()*b.goals.length)],claimed:false})
  }
  account.daily={day,list,stats:{},bonus:false}
 }
 return account.daily
}
function track(stat,n){
 const d=daily(),type=bountyTypes.find(b=>b.id===stat)
 n=Number.isFinite(n)?n:0
 d.stats[stat]=type?.max?Math.max(d.stats[stat]||0,n):(d.stats[stat]||0)+n
}
const bountyProgress=b=>Math.min(b.goal,Math.floor(daily().stats[b.type]||0))
function randomShardHero(){
 // The first hero still waiting to be recruited is favored, so recruits arrive in roster order.
 const locked=heroes.map((h,i)=>i).filter(i=>i>=3&&!isUnlocked(i))
 return locked.length&&Math.random()<.5?locked[0]:Math.floor(Math.random()*heroes.length)
}
// Pays out a finished bounty and returns the hero who received the shards, or null.
function claimBounty(b){
 if(b.claimed||bountyProgress(b)<b.goal)return null
 b.claimed=true
 const hero=randomShardHero()
 account.jade+=bountyReward.jade;account.stones+=bountyReward.stones;account.heroes[hero].shards+=bountyReward.shards
 save();return hero
}
// The reward for claiming all three: an Epic or better item and five shards.
// `stored` is false when the bag was full and the item was salvaged instead.
function claimBonus(){
 const d=daily()
 if(d.bonus||!d.list.every(b=>b.claimed))return null
 d.bonus=true
 const item=makeItem(3,0,3),hero=randomShardHero(),stored=storeItem(item)
 account.heroes[hero].shards+=5
 save();return {item,hero,stored}
}
